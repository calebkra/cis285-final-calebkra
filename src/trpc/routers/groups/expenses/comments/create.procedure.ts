import { createExpenseComment, ExpenseCommentError } from '@/lib/api'
import { expenseCommentSchema } from '@/lib/schemas'
import { baseProcedure } from '@/trpc/init'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

export const createExpenseCommentProcedure = baseProcedure
  .input(
    z.object({
      groupId: z.string().min(1).max(64),
      expenseId: z.string().min(1).max(64),
      participantId: z.string().min(1).max(64),
      comment: expenseCommentSchema,
    }),
  )
  .mutation(
    async ({
      input: {
        groupId,
        expenseId,
        participantId,
        comment: { text },
      },
    }) => {
      try {
        const comment = await createExpenseComment(
          groupId,
          expenseId,
          participantId,
          text,
        )
        return { commentId: comment.id }
      } catch (error) {
        if (error instanceof ExpenseCommentError) {
          throw new TRPCError({
            code:
              error.code === 'EXPENSE_NOT_FOUND' ? 'NOT_FOUND' : 'BAD_REQUEST',
            message: error.message,
          })
        }
        throw error
      }
    },
  )
