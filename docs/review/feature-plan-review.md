# Review of the feature plan: Expense Comments

Reviewed document: [`docs/final/feature-plan.md`](../final/feature-plan.md)
(with [`design/final/sequence.puml`](../../design/final/sequence.puml)).

The plan was checked against the existing code for inconsistencies and
problems. Nine findings were made. Each one is listed below with the decision
that was taken and where it was applied.

## Summary

| # | Finding | Type | Decision | Applied in |
| --- | --- | --- | --- | --- |
| 1 | Removing a participant deletes their comments | Design problem | Accept the behavior and document it | FR-05, Out of scope |
| 2 | Validation messages planned in the wrong place | Inconsistency | Fixed | Section 2 (`messages/en-US.json` row) |
| 3 | Recurring expenses not covered | Gap | Fixed | Out of scope |
| 4 | Source of the participant list unclear | Inconsistency | Component makes the call itself | Section 4, UI |
| 5 | Existing diagrams will be out of date | Gap | Not updated; documented | Out of scope |
| 6 | Document longer than the 2–3 pages asked for | Minor | Cut one table only | Section 2 |
| 7 | Pseudo-code typo in the Prisma `select` | Minor | Fixed | Section 4, API |
| 8 | Sequence diagram error arrows skip the route handler | Minor | Fixed | `sequence.puml` |
| 9 | FR-04 hard to test as written | Minor | Fixed | FR-04 |

## Findings

### 1. Removing a participant deletes their comments (design problem)

The plan makes the comment author's foreign key `onDelete: Cascade`. On the
group edit page, `updateGroup` in `src/lib/api.ts` deletes every participant who
was removed from the form. Only participants who have expenses are protected
from removal (`participantsWithExpenses` in `getDetails.procedure.ts`). Someone
who has only commented can therefore be removed, and the cascade silently
deletes all their comments.

Options considered:
- **(a)** Make `participantId` optional with `onDelete: SetNull` and save an
  `authorName` copy, so old comments still show a name.
- **(b)** Also protect participants who have comments from removal. This would
  add `getDetails.procedure.ts` / `getGroupExpensesParticipants` to the files
  that change.
- **(c)** Accept the behavior and say so in the plan.

**Decision:** (c). FR-05 now covers deletion with the author and has a second
Given/When/Then for a participant who has only commented. Out of scope says
comments are not kept when their author is removed.

### 2. Validation messages planned in the wrong place (inconsistency)

The plan used the zod message keys `commentRequired` and `commentTooLong`. The
existing form code looks these up in the `SchemaErrors` section of
`messages/en-US.json` (`useTranslations("SchemaErrors")` in
`src/components/ui/form.tsx`), but section 2 only listed an `ExpenseComments`
section.

**Decision:** section 2 now says to add an `ExpenseComments` section for the
labels and the two keys under `SchemaErrors`.

### 3. Recurring expenses not covered (gap)

`createRecurringExpenses` creates the next expense in a series by copying
`paidFor` and `documents`. It would not copy comments. That is probably the
wanted behavior, but the plan did not say so.

**Decision:** Out of scope now says comments are not copied to the next
expense in a recurring series.

### 4. Source of the participant list unclear (inconsistency)

The UI section said the "Comment as" dropdown uses the group "already loaded
with `trpc.groups.get`", but the component was described as
`<ExpenseComments groupId expenseId />`, with no participants in its props.

**Decision:** the component calls `trpc.groups.get.useQuery({ groupId })`
itself. `EditExpenseForm` already makes the same query, so it is answered from
the React Query cache without another request.

### 5. Existing diagrams will be out of date (gap)

Section 4 adds a model, but `design/final/data-model.puml` and
`design/final/architecture.puml` do not show it.

**Decision:** the diagrams are not updated. Out of scope now says they show the
system before this feature.

### 6. Document longer than the template asks for (minor)

About 2,300 words plus code blocks and tables, roughly 4–5 pages against the
2–3 pages asked for. Two cuts were suggested: the "reused without changing"
table in section 2, and the full `Expense` / `Participant` snippets in
section 4.

**Decision:** only the table was cut. The snippets in section 4 stay. The
plan is still longer than the template's page count.

### 7. Pseudo-code typo (minor)

`include: { author: { select: { id, name } } }` is not valid Prisma.

**Decision:** changed to `select: { id: true, name: true }`.

### 8. Sequence diagram error arrows skip the route handler (minor)

In the error branches, `proc --> client` went around the route handler, while
the success path returned through `route`.

**Decision:** both error paths now return `proc --> route`, then
`route --> client`.

### 9. FR-04 hard to test as written (minor)

FR-04 checked "over 280 characters", but the textarea could simply stop typing
at 280, in which case 281 characters could never be entered.

**Decision:** the browser check now pastes 281 characters (the textarea does
not stop input at 280). A separate bullet says the API checks the same rule
even if the browser check is skipped.

## What the review did not change

- Authentication stays out of scope: the author is whichever participant the
  user picks, so who posted a comment is not verified.
- Posting a comment does not add an entry to the activity log.
