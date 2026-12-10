import {
  createExpenseComment,
  ExpenseCommentError,
  listExpenseComments,
} from './api'
import { prisma } from './prisma'
import { EXPENSE_COMMENT_MAX, expenseCommentSchema } from './schemas'

jest.mock('./prisma', () => ({
  prisma: {
    expense: { findFirst: jest.fn() },
    participant: { findFirst: jest.fn() },
    expenseComment: { findMany: jest.fn(), create: jest.fn() },
  },
}))

jest.mock('./random', () => ({
  randomId: () => 'comment-id-1',
}))

function textIssues(text: unknown): string[] {
  const result = expenseCommentSchema.safeParse({ text })
  return result.success ? [] : result.error.issues.map((i) => i.message)
}

describe('expenseCommentSchema (FR-04)', () => {
  it('accepts a normal comment and trims the spaces around it', () => {
    const result = expenseCommentSchema.safeParse({ text: '  Paid by card  ' })
    expect(result.success).toBe(true)
    expect(result.data?.text).toBe('Paid by card')
  })

  it('rejects an empty comment and one made only of spaces', () => {
    expect(textIssues('')).toEqual(['commentRequired'])
    expect(textIssues('   \n\t ')).toEqual(['commentRequired'])
  })

  it('accepts exactly 280 characters and rejects 281', () => {
    expect(textIssues('a'.repeat(EXPENSE_COMMENT_MAX))).toEqual([])
    expect(textIssues('a'.repeat(EXPENSE_COMMENT_MAX + 1))).toEqual([
      'commentTooLong',
    ])
  })

  it('does not count the trimmed spaces towards the limit', () => {
    expect(textIssues(` ${'a'.repeat(EXPENSE_COMMENT_MAX)} `)).toEqual([])
  })

  it('rejects input that is not a string', () => {
    expect(textIssues(undefined).length).toBeGreaterThan(0)
    expect(textIssues(42).length).toBeGreaterThan(0)
  })
})

describe('createExpenseComment (FR-02, FR-03)', () => {
  beforeEach(() => jest.resetAllMocks())

  it('saves the comment when the expense and the author are in the group', async () => {
    jest.mocked(prisma.expense.findFirst).mockResolvedValue({ id: 'e1' } as any)
    jest
      .mocked(prisma.participant.findFirst)
      .mockResolvedValue({ id: 'p1' } as any)
    jest
      .mocked(prisma.expenseComment.create)
      .mockResolvedValue({ id: 'comment-id-1' } as any)

    await createExpenseComment('g1', 'e1', 'p1', 'Paid by card')

    expect(prisma.expense.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'e1', groupId: 'g1' } }),
    )
    expect(prisma.participant.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'p1', groupId: 'g1' } }),
    )
    expect(prisma.expenseComment.create).toHaveBeenCalledWith({
      data: {
        id: 'comment-id-1',
        expenseId: 'e1',
        participantId: 'p1',
        text: 'Paid by card',
      },
    })
  })

  it('refuses an expense that is not in the group, and saves nothing', async () => {
    jest.mocked(prisma.expense.findFirst).mockResolvedValue(null)

    await expect(
      createExpenseComment('g1', 'other-group-expense', 'p1', 'Hi'),
    ).rejects.toMatchObject({ code: 'EXPENSE_NOT_FOUND' })
    expect(prisma.expenseComment.create).not.toHaveBeenCalled()
  })

  it('refuses an author who is not a participant of the group, and saves nothing', async () => {
    jest.mocked(prisma.expense.findFirst).mockResolvedValue({ id: 'e1' } as any)
    jest.mocked(prisma.participant.findFirst).mockResolvedValue(null)

    const attempt = createExpenseComment('g1', 'e1', 'stranger', 'Hi')
    await expect(attempt).rejects.toBeInstanceOf(ExpenseCommentError)
    await expect(attempt).rejects.toMatchObject({
      code: 'PARTICIPANT_NOT_FOUND',
    })
    expect(prisma.expenseComment.create).not.toHaveBeenCalled()
  })
})

describe('listExpenseComments (FR-01)', () => {
  beforeEach(() => jest.resetAllMocks())

  it('asks for the comments of one expense in the group, oldest first, with the author name', async () => {
    const rows = [{ id: 'c1', text: 'Hi', author: { id: 'p1', name: 'Alice' } }]
    jest.mocked(prisma.expenseComment.findMany).mockResolvedValue(rows as any)

    await expect(listExpenseComments('g1', 'e1')).resolves.toBe(rows)

    expect(prisma.expenseComment.findMany).toHaveBeenCalledWith({
      where: { expenseId: 'e1', expense: { groupId: 'g1' } },
      orderBy: [{ createdAt: 'asc' }],
      include: { author: { select: { id: true, name: true } } },
    })
  })
})
