import QuestionPage, { type QuestionPageProps } from './QuestionPage'
import './Q1Page.css'

type Props = Omit<QuestionPageProps, 'number'>
export default function Q1Page(props: Props) { return <QuestionPage number={1} {...props} /> }
