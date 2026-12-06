import QuestionPage, { type QuestionPageProps } from './QuestionPage'
import './Q4Page.css'

type Props = Omit<QuestionPageProps, 'number'>
export default function Q4Page(props: Props) { return <QuestionPage number={4} {...props} /> }
