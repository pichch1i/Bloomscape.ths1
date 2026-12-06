import Q1Page from './Q1Page'
import Q2Page from './Q2Page'
import Q3Page from './Q3Page'
import Q4Page from './Q4Page'
import Q5Page from './Q5Page'
import Q6Page from './Q6Page'
import Q7Page from './Q7Page'
import type { ComponentProps } from 'react'

const questions = [Q1Page, Q2Page, Q3Page, Q4Page, Q5Page, Q6Page, Q7Page]

export default function QuizPage({ number, ...props }: ComponentProps<typeof Q1Page> & { number: number }) {
  const Question = questions[number - 1]
  return <Question {...props} />
}
