import { listExpenseComments } from '@/lib/api'
import { baseProcedure } from '@/trpc/init'
import { z } from 'zod'

export const listExpenseCommentsProcedure = baseProcedure
  .input(
    z.object({
      groupId: z.string().min(1).max(64),
      expenseId: z.string().min(1).max(64),
    }),
  )
  .query(async ({ input: { groupId, expenseId } }) => {
    const comments = await listExpenseComments(groupId, expenseId)
    return { comments }
  })
