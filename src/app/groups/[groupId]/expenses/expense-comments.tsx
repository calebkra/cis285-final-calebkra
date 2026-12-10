'use client'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from '@/components/ui/form'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/use-toast'
import { useActiveUser } from '@/lib/hooks'
import {
  EXPENSE_COMMENT_MAX,
  expenseCommentSchema,
  ExpenseCommentValues,
} from '@/lib/schemas'
import { formatDate } from '@/lib/utils'
import { trpc } from '@/trpc/client'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'

/**
 * Comments on an expense: the existing ones, oldest first, and a box to add
 * one. It is rendered next to the expense form, not inside it, so posting a
 * comment never submits the expense. It loads its own data, so a failure here
 * is shown in this card and leaves the expense form usable.
 */
export function ExpenseComments({
  groupId,
  expenseId,
}: {
  groupId: string
  expenseId: string
}) {
  const t = useTranslations('ExpenseComments')
  const locale = useLocale()
  const { toast } = useToast()
  const utils = trpc.useUtils()

  const { data: groupData } = trpc.groups.get.useQuery({ groupId })
  const participants = groupData?.group?.participants ?? []

  const {
    data: commentsData,
    isLoading,
    isError,
  } = trpc.groups.expenses.comments.list.useQuery({ groupId, expenseId })
  const comments = commentsData?.comments ?? []

  const { mutateAsync: createComment } =
    trpc.groups.expenses.comments.create.useMutation()

  // The author defaults to the participant the user picked for this group
  // ("active user"), and can be changed here.
  const activeUserId = useActiveUser(groupId)
  const [pickedAuthorId, setPickedAuthorId] = useState<string>()
  const defaultAuthorId = participants.some((p) => p.id === activeUserId)
    ? activeUserId
    : undefined
  const authorId = pickedAuthorId ?? defaultAuthorId ?? ''

  const form = useForm<ExpenseCommentValues>({
    resolver: zodResolver(expenseCommentSchema),
    defaultValues: { text: '' },
    mode: 'onChange',
  })
  const text = useWatch({ control: form.control, name: 'text' })
  const canPost =
    !!authorId &&
    expenseCommentSchema.safeParse({ text }).success &&
    !form.formState.isSubmitting

  async function submit(values: ExpenseCommentValues) {
    try {
      await createComment({
        groupId,
        expenseId,
        participantId: authorId,
        comment: values,
      })
    } catch {
      // Keep the text so the user can try again.
      toast({ title: t('postError'), variant: 'destructive' })
      return
    }
    form.reset({ text: '' })
    await utils.groups.expenses.comments.list.invalidate({ groupId, expenseId })
  }

  return (
    <Card className="mt-4" data-testid="expense-comments">
      <CardHeader>
        <CardTitle>{t('title', { count: comments.length })}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {isLoading ? (
          <Skeleton className="h-12 w-full" />
        ) : isError ? (
          <p className="text-sm text-destructive">{t('loadError')}</p>
        ) : comments.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('empty')}</p>
        ) : (
          <ul className="flex flex-col divide-y">
            {comments.map((comment) => (
              <li
                key={comment.id}
                className="py-3 first:pt-0"
                data-testid="expense-comment"
              >
                <div className="text-sm">
                  <span className="font-semibold">{comment.author.name}</span>
                  <span className="text-muted-foreground">
                    {' · '}
                    {formatDate(new Date(comment.createdAt), locale, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>
                <p className="mt-1 text-sm whitespace-pre-wrap break-words">
                  {comment.text}
                </p>
              </li>
            ))}
          </ul>
        )}

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(submit)}
            className="flex flex-col gap-3"
          >
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">
                {t('commentAs')}
              </span>
              <Select value={authorId} onValueChange={setPickedAuthorId}>
                <SelectTrigger
                  className="w-48"
                  data-testid="comment-author"
                  aria-label={t('commentAs')}
                >
                  <SelectValue placeholder={t('authorPlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {participants.map(({ id, name }) => (
                    <SelectItem key={id} value={id}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <FormField
              control={form.control}
              name="text"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <Textarea
                      className="text-base"
                      rows={3}
                      placeholder={t('placeholder')}
                      aria-label={t('placeholder')}
                      data-testid="comment-text"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex items-center justify-between">
              <span
                className="text-xs text-muted-foreground"
                data-testid="comment-counter"
              >
                {t('counter', { count: text.length, max: EXPENSE_COMMENT_MAX })}
              </span>
              <Button
                type="submit"
                disabled={!canPost}
                data-testid="comment-post"
              >
                {form.formState.isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />{' '}
                    {t('posting')}
                  </>
                ) : (
                  t('post')
                )}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}
