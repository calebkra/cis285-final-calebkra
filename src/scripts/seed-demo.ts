// Creates a demo group for the "Expense comments" feature. Safe to run again:
// it removes the previous demo group first (its participants, expenses and
// comments go with it), then recreates it with the same ids.
//
//   npm run seed:demo
//   -> http://localhost:3000/groups/final-demo
import 'dotenv/config'
import { ActivityType, SplitMode } from '@/generated/prisma/client'
import { prisma } from '@/lib/prisma'

const GROUP_ID = 'final-demo'

const alice = `${GROUP_ID}-alice`
const bob = `${GROUP_ID}-bob`
const carol = `${GROUP_ID}-carol`
const everyone = [alice, bob, carol]

const minutesAgo = (minutes: number) =>
  new Date(Date.now() - minutes * 60 * 1000)

const expenses = [
  {
    id: `${GROUP_ID}-groceries`,
    title: 'Groceries',
    amount: 4500,
    paidById: alice,
    comments: [
      { by: alice, text: 'Paid with my card, receipt is in the bag.', ago: 95 },
      { by: bob, text: 'Thanks! I will send my share tonight.', ago: 60 },
      { by: carol, text: 'Can we buy the oat milk next time too?', ago: 12 },
    ],
  },
  {
    id: `${GROUP_ID}-pizza`,
    title: 'Pizza night',
    amount: 6000,
    paidById: bob,
    comments: [
      { by: bob, text: 'Added the tip, it was 15%.', ago: 240 },
      { by: alice, text: 'Sounds right.', ago: 200 },
    ],
  },
  {
    id: `${GROUP_ID}-internet`,
    title: 'Internet bill',
    amount: 3000,
    paidById: carol,
    comments: [],
  },
]

async function main() {
  await prisma.$transaction(async (tx) => {
    // Cascades to participants, expenses, comments and activities.
    await tx.group.deleteMany({ where: { id: GROUP_ID } })

    await tx.group.create({
      data: {
        id: GROUP_ID,
        name: 'Final demo: Expense comments',
        information:
          'Open an expense and use "Edit" to see its comments and add one.',
        currency: '$',
        currencyCode: 'USD',
        participants: {
          create: [
            { id: alice, name: 'Alice' },
            { id: bob, name: 'Bob' },
            { id: carol, name: 'Carol' },
          ],
        },
      },
    })

    for (const expense of expenses) {
      await tx.expense.create({
        data: {
          id: expense.id,
          groupId: GROUP_ID,
          title: expense.title,
          amount: expense.amount,
          paidById: expense.paidById,
          splitMode: SplitMode.EVENLY,
          categoryId: 0,
          paidFor: {
            create: everyone.map((participantId) => ({
              participantId,
              shares: 1,
            })),
          },
          comments: {
            create: expense.comments.map((comment, i) => ({
              id: `${expense.id}-comment-${i + 1}`,
              participantId: comment.by,
              text: comment.text,
              createdAt: minutesAgo(comment.ago),
            })),
          },
        },
      })
      await tx.activity.create({
        data: {
          id: `${expense.id}-activity`,
          groupId: GROUP_ID,
          activityType: ActivityType.CREATE_EXPENSE,
          participantId: expense.paidById,
          expenseId: expense.id,
          data: expense.title,
        },
      })
    }
  })

  const commentCount = await prisma.expenseComment.count({
    where: { expense: { groupId: GROUP_ID } },
  })
  console.log(
    `Demo group "${GROUP_ID}" ready: 3 participants, ${expenses.length} expenses, ${commentCount} comments.`,
  )
  console.log(`Open /groups/${GROUP_ID}`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
