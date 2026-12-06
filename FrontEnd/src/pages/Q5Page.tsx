import QuestionPage, { type QuestionPageProps } from './QuestionPage'
import './Q5Page.css'

type Props = Omit<QuestionPageProps, 'number'>
export default function Q5Page(props: Props) { return <QuestionPage number={5} {...props} /> }
