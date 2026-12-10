# Feature plan: Expense Comments

## 1. Existing system (Part A)

### Architecture

See [`design/final/architecture.puml`](../../design/final/architecture.puml).
The app is a Next.js App Router project that runs as a single server. The browser
first receives pages rendered on the server from `src/app/` (the groups list and a
group's expenses, balances, stats, activity, information and edit tabs). These
pages are built from shared components in `src/components/` and UI primitives in
`src/components/ui/`. After the page loads, the client components fetch and change
data through the tRPC React client (`src/trpc/client.tsx`). It sends batched HTTP
requests, serialized with superjson, to one route handler at `/api/trpc/[trpc]`.
That route hands each call to `appRouter` (`src/trpc/routers/_app.ts`), which
holds the `groups` router (with sub-routers `expenses`, `balances`, `stats` and
`activities`) and the `categories` router. The procedures check their input against
the zod schemas in `src/lib/schemas.ts`. They then call the shared logic in
`src/lib/`: data access in `api.ts`, and calculations in `balances.ts`,
`totals.ts`, `shares.ts`, `recurrence.ts` and `monthly-spending.ts`. All database
access goes through one Prisma Client instance (`src/lib/prisma.ts`, using the
`pg` driver adapter), which runs SQL against PostgreSQL. A few paths do not go
through tRPC:
- server actions: receipt scanning and category extraction, which call OpenAI
- `/api/s3-upload`, which stores expense documents in S3
- the CSV/JSON export routes, which query Prisma directly
- the cron route that purges deleted groups, and the health routes

### Data model

See [`design/final/data-model.puml`](../../design/final/data-model.puml).
`Group` is the central model. A group has a name, a currency and an optional
`deleteAt` date for scheduled deletion. It owns many `Participant`, `Expense` and
`Activity` rows, and deleting a group deletes all of them (`onDelete: Cascade`).
Each `Expense` belongs to one group and has one payer (`paidBy`, a `Participant`).
It can have a `Category`. Its `amount` is stored as an integer in minor units
(cents). Multi-currency fields (`originalAmount`, `originalCurrency`,
`conversionRate`) are optional. The expense also has a `splitMode` (enum
`SplitMode`) and a `recurrenceRule` (enum `RecurrenceRule`). `ExpensePaidFor`
records who an expense is split between. It is a join table with a composite key
`(expenseId, participantId)` and a `shares` weight, so the relationship between
`Expense` and `Participant` is many-to-many. An expense can have many
`ExpenseDocument` images (receipts) and at most one `RecurringExpenseLink`, which
records when the next copy of a recurring expense should be created.
`Activity` is an audit log for each group, typed by the `ActivityType` enum. Its
`participantId` and `expenseId` are plain columns, not foreign keys, so log
entries remain after the expense they describe has been deleted.

### Request trace: "add an expense"

1. **Page.** `src/app/groups/[groupId]/expenses/create/page.tsx` is a server
   component. It reads `groupId` from the URL and renders `<CreateExpenseForm>`,
   passing the runtime feature flags.
2. **Form container.** `src/app/groups/[groupId]/expenses/create-expense-form.tsx`
   (`'use client'`) loads the group and categories with
   `trpc.groups.get.useQuery` and `trpc.categories.list.useQuery`. It creates the
   new expense's id in advance with `randomId()` from `src/lib/random.ts`, so that
   the split shown in the form is the one that gets saved. It also sets up
   `trpc.groups.expenses.create.useMutation()`.
3. **Form and client-side validation.**
   `src/app/groups/[groupId]/expenses/expense-form.tsx` renders the form with
   `react-hook-form`, validated by `zodResolver(expenseFormSchema)` from
   `src/lib/schemas.ts`. When the user submits, `submit()` turns the amounts into
   minor units, removes the currency-conversion fields if no conversion is needed,
   and calls `onSubmit(values, activeUserId)`.
4. **tRPC call.** The `onSubmit` in `CreateExpenseForm` calls
   `createExpenseMutateAsync({ groupId, expenseFormValues, participantId, expenseId })`.
   The tRPC client in `src/trpc/client.tsx` (`httpBatchLink` + superjson) sends
   this as a POST to `/api/trpc/groups.expenses.create`.
5. **Route handler.** `src/app/api/trpc/[trpc]/route.ts` passes the request to
   `fetchRequestHandler` along with `appRouter` from `src/trpc/routers/_app.ts`.
   The router finds the procedure through `groupsRouter` and then
   `groupExpensesRouter` (`src/trpc/routers/groups/expenses/index.ts`).
6. **Procedure and server-side validation.**
   `src/trpc/routers/groups/expenses/create.procedure.ts` checks the input again
   with zod: a non-empty `groupId`, the same `expenseFormSchema`, an optional
   `participantId`, and an optional `expenseId` that must match the 21-character
   nanoid format. It then calls `createExpense(...)`.
7. **Shared logic.** `createExpense` in `src/lib/api.ts`:
   - loads the group with `getGroup` and checks that the payer and every
     `paidFor` participant belong to the group
   - writes a `CREATE_EXPENSE` row with `logActivity`
   - if `recurrenceRule` is not `NONE`, builds a `RecurringExpenseLink` payload
     (`nextRecurringDate` from `src/lib/recurrence.ts`)
8. **Database.** In the same function, a single `prisma.expense.create` (Prisma
   Client from `src/lib/prisma.ts`) inserts the `Expense` row, its
   `ExpensePaidFor` rows (`createMany`), its `ExpenseDocument` rows and, if
   needed, the `RecurringExpenseLink`. These are nested writes, so they all go to
   PostgreSQL together.
9. **Response.** The procedure returns `{ expenseId }`. Back in
   `CreateExpenseForm`, the client invalidates the `groups.expenses` and
   `groups.stats` query caches and redirects with `router.push('/groups/<id>')`.
   The expense list then fetches the new expense with `groups.expenses.list`. If
   the mutation fails, the form creates a fresh `expenseId`, so that a retry does
   not collide with an expense the server may already have created.

## 2. Existing code I will change

I found these files by tracing the edit-expense page and the existing
`groups.expenses` procedures with AI, then checked each one by hand.

**Existing files to change**

| File | What it does today |
| --- | --- |
| `prisma/schema.prisma` | Defines every database model and enum, and is where the new `ExpenseComment` model and its relations to `Expense` and `Participant` will go. |
| `src/lib/schemas.ts` | Holds the zod schemas shared by forms and tRPC (`expenseFormSchema`, `groupFormSchema`), and will get the new `expenseCommentSchema`. |
| `src/lib/api.ts` | The data-access layer that every tRPC procedure calls to read and write through Prisma (`createExpense`, `getExpense`, `logActivity`, …); it will get `listExpenseComments` and `createExpenseComment`. |
| `src/trpc/routers/groups/expenses/index.ts` | Combines the expense procedures (`list`, `get`, `create`, `update`, `delete`) into `groupExpensesRouter`; it will mount a new `comments` sub-router. |
| `src/app/groups/[groupId]/expenses/edit-expense-form.tsx` | Client component for the edit page that loads the group, categories and expense with tRPC and renders `ExpenseForm`; it will also render the new comments section. |
| `messages/en-US.json` | English UI strings for next-intl; it will get an `ExpenseComments` section for the comment card's labels, and two keys, `commentRequired` and `commentTooLong`, under the existing `SchemaErrors` section, which is where `src/components/ui/form.tsx` looks up zod error messages (other locales fall back to English through the `deepmerge` in `src/i18n/request.ts`). |

**New files**

| File | Purpose |
| --- | --- |
| `prisma/migrations/<timestamp>_add_expense_comments/migration.sql` | Created by Prisma Migrate to add the `ExpenseComment` table, its foreign keys and an index. |
| `src/trpc/routers/groups/expenses/comments/index.ts` | `expenseCommentsRouter`, which holds `list` and `create`. |
| `src/trpc/routers/groups/expenses/comments/list.procedure.ts` | Query that returns an expense's comments, oldest first, with each author's name. |
| `src/trpc/routers/groups/expenses/comments/create.procedure.ts` | Mutation that checks and saves one new comment. |
| `src/app/groups/[groupId]/expenses/expense-comments.tsx` | Client component that shows the comment list and the "add comment" box. |
| `src/lib/expense-comments.test.ts` | Jest unit tests for the comment schema and the `createExpenseComment` / `listExpenseComments` functions (built instead of the `schemas.test.ts` cases and the Playwright spec first planned here). |
| `src/scripts/seed-demo.ts` | The `npm run seed:demo` script, which creates the demo group `final-demo` with 3 participants, 3 expenses and 5 comments, and can be run again safely. |

## 3. Requirements

**FR-01: View comments.** The edit page shows all comments on the expense,
oldest first, with each comment's text, author name and time.
- *Given* an expense with two comments, *when* a participant opens its edit page,
  *then* both comments are shown in the order they were posted, each with its
  author's name and a time formatted for the user's locale.

**FR-02: Add a comment.** A participant can type a short comment and post it.
It then appears in the list without reloading the page.
- *Given* the edit page of an expense and an active user "Alice", *when* she
  types "Paid with my card" and clicks **Post**, *then* the comment is saved and
  appears at the bottom of the list as "Alice · <now>". The input is cleared.

**FR-03: Choose the author.** A comment's author must be a participant of the
group. By default this is the group's active user; otherwise the user picks one.
- *Given* no active user is set for the group, *when* the user opens the comment
  box, *then* the **Post** button stays disabled until a participant is chosen
  from the "Comment as" dropdown.

**FR-04: Validate comments.** Comments must be 1–280 characters after spaces
at the start and end are trimmed. The server checks this as well as the browser.
- *Given* the comment box, *when* the user enters only spaces, or pastes text
  of 281 characters (the textarea does not stop input at 280, so the browser
  test pastes 281 characters to check the limit), *then* **Post** is disabled
  and a message is shown.
- The API checks the same rule even if the browser check is skipped. *Given*
  the same bad input, *when* it is sent straight to
  `groups.expenses.comments.create`, *then* the server answers with
  `BAD_REQUEST` and saves nothing.

**FR-05: Comments are deleted with their expense or author.** Deleting an
expense, or purging its group, also deletes its comments. Removing a participant
from the group on the group edit page also deletes every comment they wrote.
This is accepted behavior: only participants with expenses are protected from
removal, so a participant who has only commented can still be removed.
- *Given* an expense with comments, *when* it is deleted from the edit page,
  *then* its rows in `ExpenseComment` are removed too (`onDelete: Cascade`).
- *Given* a participant "Carol" who has posted comments but has no expenses,
  *when* she is removed from the group on the group edit page, *then* her
  comments are deleted and no longer appear on any expense.

**NFR-01: Existing features keep working.** The change only adds things: one new
table and new procedures. No existing column, procedure or URL changes, the edit
form saves and deletes expenses exactly as before, and the whole existing
`npm test` and Playwright e2e suite still passes. If loading comments fails, the
edit form still works: the comments section shows an error message and does not
block the form.

**Out of scope**
- Editing or deleting individual comments.
- Comments on the *create* expense page. The expense does not exist yet.
- Showing comments, or a comment count, on the expense list or in CSV/JSON export.
- Notifications, @mentions, replies/threads, reactions, attachments, or live
  updates while another user posts.
- New entries in the activity log (`ActivityType` stays the same).
- Keeping comments when their author is removed from the group. They are
  deleted with the participant (see FR-05), and participants who have only
  commented are not protected from removal.
- Copying comments to the next expense in a recurring series. Each new
  occurrence created by `createRecurringExpenses` starts with no comments.
- Updating the existing diagrams. `design/final/data-model.puml` and
  `design/final/architecture.puml` show the system before this feature, and will
  not be changed to include `ExpenseComment` or the `comments` sub-router.
- Authentication. Like the rest of the app, the author is whichever participant
  the user chooses, so who posted a comment is not verified.

## 4. Design

### Database

New model in `prisma/schema.prisma`, plus a back-relation field on both
`Expense` and `Participant`:

```prisma
model ExpenseComment {
  id            String      @id
  expense       Expense     @relation(fields: [expenseId], references: [id], onDelete: Cascade)
  expenseId     String
  author        Participant @relation(fields: [participantId], references: [id], onDelete: Cascade)
  participantId String
  text          String      @db.VarChar(280)
  createdAt     DateTime    @default(now())

  @@index([expenseId, createdAt])
}

model Expense {
  // ...existing fields...
  comments ExpenseComment[]
}

model Participant {
  // ...existing fields...
  expenseComments ExpenseComment[]
}
```

- `id` uses `randomId()`, like every other model.
- Both foreign keys cascade. Deleting an expense removes its comments (FR-05),
  and purging a group removes everything, because `Group` already cascades to
  `Expense` and `Participant`.
- The author's name is not copied into the comment. It is read through the
  `author` relation, so renaming a participant also updates the name on their
  comments.
- The `(expenseId, createdAt)` index matches the only query, "comments for one
  expense, oldest first".
- **Migration:** `npx prisma migrate dev --name add_expense_comments` creates
  `prisma/migrations/<timestamp>_add_expense_comments/migration.sql`. It adds
  `CREATE TABLE "ExpenseComment"`, two foreign keys and one index, and does not
  touch existing tables.

### API (tRPC)

A new sub-router mounted at `groups.expenses.comments`. Both procedures share a
zod schema added to `src/lib/schemas.ts`:

```ts
export const expenseCommentSchema = z.object({
  text: z.string().trim().min(1, 'commentRequired').max(280, 'commentTooLong'),
})
```

| Procedure | Type | Input (zod) | Returns |
| --- | --- | --- | --- |
| `groups.expenses.comments.list` | query | `{ groupId: z.string().min(1), expenseId: z.string().min(1) }` | `{ comments: { id, text, createdAt, author: { id, name } }[] }` |
| `groups.expenses.comments.create` | mutation | `{ groupId: z.string().min(1), expenseId: z.string().min(1), participantId: z.string().min(1), comment: expenseCommentSchema }` | `{ commentId }` |

Checks done on the server in `src/lib/api.ts`, on top of the zod checks:
- `listExpenseComments(groupId, expenseId)` queries `prisma.expenseComment.findMany`
  with `where: { expenseId, expense: { groupId } }`,
  `orderBy: { createdAt: 'asc' }` and `include: { author: { select: { id: true, name: true } } }`.
  Filtering on `groupId` means a guessed expense id from another group returns
  nothing.
- `createExpenseComment(groupId, expenseId, participantId, text)` first checks
  that the expense belongs to `groupId` and that the participant belongs to the
  same group. If either check fails, the procedure throws a `TRPCError` with code
  `NOT_FOUND` or `BAD_REQUEST`. Otherwise it calls
  `prisma.expenseComment.create`.
- No existing procedure changes. `groups.expenses.get` keeps the same output.

### UI

Only the **edit expense page** (`/groups/[groupId]/expenses/[expenseId]/edit`)
changes:
- `EditExpenseForm` renders a new `<ExpenseComments groupId expenseId />` card
  under `ExpenseForm`.
- The card is placed outside the expense `<form>` element, so posting a comment
  never submits the expense, and saving the expense never posts a comment.

```
┌────────────────────────────────────────────────────────┐
│  Edit expense                                          │
│  [ title ] [ amount ] [ paid by ] [ split … ]          │
│                                      [Save] [Delete]   │
└────────────────────────────────────────────────────────┘
┌────────────────────────────────────────────────────────┐
│  Comments (2)                                          │
│ ───────────────────────────────────────────────────────│
│  Alice · Dec 8, 2026, 6:02 PM                          │
│  Paid with my card, I'll send the receipt.             │
│ ───────────────────────────────────────────────────────│
│  Bob · Dec 8, 2026, 6:15 PM                            │
│  Thanks! I owe you for the drinks too.                 │
│ ───────────────────────────────────────────────────────│
│  Comment as: [ Alice ▾ ]                               │
│  ┌──────────────────────────────────────────────────┐  │
│  │ Write a comment…                                 │  │
│  └──────────────────────────────────────────────────┘  │
│  23 / 280                                    [ Post ]  │
└────────────────────────────────────────────────────────┘
```

- **Author.** "Comment as" defaults to `useActiveUser(groupId)`. If no active user
  is set, the user picks a participant. `ExpenseComments` gets the participant
  list itself by calling `trpc.groups.get.useQuery({ groupId })`.
  `EditExpenseForm` already makes the same query, so it is answered from the
  React Query cache without another request.
- **Time.** Shown with `formatDate(createdAt, locale, { dateStyle: 'medium', timeStyle: 'short' })`.
- **Existing components.** The card is built from `Card`, `Textarea`, `Select`
  and `Button` in `src/components/ui/`, so it matches the rest of the app.
- **After posting.** The client calls `utils.groups.expenses.comments.list.invalidate({ groupId, expenseId })`
  and clears the textarea.
- **Loading and errors.** A loading skeleton shows while comments load. An error
  message appears inside the card only, so the expense form is not affected
  (NFR-01).

### Sequence diagram

See [`design/final/sequence.puml`](../../design/final/sequence.puml). It shows
two flows:
- **Opening the edit page:** `comments.list` goes from the browser through tRPC
  to `api.ts`, Prisma and PostgreSQL.
- **Posting a comment:** `comments.create` passes zod validation, the server
  checks group membership, Prisma runs the `INSERT`, and the client invalidates
  the list and fetches it again.

## 5. Test results

Run on 2026-12-10 against the local PostgreSQL database and the dev server on
port 3000. `npm test`: 44 suites, 528 tests, all passed. `npm run check-types`
and `npm run check-formatting`: no errors. The new Jest file
`src/lib/expense-comments.test.ts` has 9 tests, run in both timezone projects
(18 runs), all passed.

| Requirement | Test | Result |
| --- | --- | --- |
| FR-01 View comments | Jest: `listExpenseComments` asks for the comments of one expense in the group, oldest first, with the author name | Pass |
| FR-01 View comments | Manual: `groups.expenses.comments.list` over HTTP returned the seeded comments in order with `author.name` | Pass |
| FR-01 View comments | Comment list on the edit page in a browser | Not run (no browser test; the edit page returned HTTP 200) |
| FR-02 Add a comment | Jest: `createExpenseComment` saves the comment when the expense and author are in the group | Pass |
| FR-02 Add a comment | Manual: `comments.create` over HTTP saved a comment, spaces were trimmed, and it appeared in `list` | Pass |
| FR-02 Add a comment | Post button, cleared textarea and refreshed list in a browser | Not run |
| FR-03 Choose the author | Jest: author who is not a participant of the group is refused and nothing is saved | Pass |
| FR-03 Choose the author | Manual: `comments.create` with an unknown `participantId` returned `BAD_REQUEST` | Pass |
| FR-03 Choose the author | "Comment as" dropdown and disabled Post button in a browser | Not run |
| FR-04 Validate comments | Jest: schema accepts a normal comment and trims it; rejects empty or spaces-only (`commentRequired`); accepts 280 and rejects 281 characters (`commentTooLong`); trimmed spaces are not counted; non-strings are rejected | Pass |
| FR-04 Validate comments | Manual: spaces-only and 281-character input sent to `comments.create` over HTTP returned `BAD_REQUEST` and saved nothing | Pass |
| FR-04 Validate comments | Disabled Post button and error message when 281 characters are pasted, in a browser | Not run |
| Server checks | Jest: expense from another group is refused and nothing is saved. Manual: unknown group returned `NOT_FOUND` | Pass |
| FR-05 Deleted with expense or author | Manual (script against the database): deleting an expense with 2 comments removed both; removing the participant Carol removed her comment | Pass |
| NFR-01 Existing features keep working | `npm test` (all 528 existing and new tests), `npm run check-types`, `npm run check-formatting` | Pass |
| NFR-01 Existing features keep working | Playwright e2e suite (`npm run e2e:test`) | Not run (needs Docker, which is not available here) |
| Demo data | `npm run seed:demo` run twice: same result both times (1 group, 3 participants, 3 expenses, 5 comments) | Pass |


The tests that could not be run by the AI were run by the developer who implimented the feature, these tests were run by hand in the browser. The results are as follows:

Requirement | Test | Result |
| --- | --- | --- |
| FR-01 View comments | Comment list on the edit page in a browser | Pass |
| FR-02 Add a comment | Post button, cleared textarea and refreshed list in a browser | Pass |
| FR-03 Choose the author | "Comment as" dropdown and disabled Post button in a browser | Pass |
| FR-04 Validate comments | Disabled Post button and error message when 281 characters are pasted, in a browser | Pass |
| NFR-01 Existing features keep working | Playwright e2e suite (`npm run e2e:test`) | Not run (needs Docker, which is not available here) |
