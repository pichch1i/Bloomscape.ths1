import QuestionPage, { type QuestionPageProps } from './QuestionPage'
import './Q2Page.css'

type Props = Omit<QuestionPageProps, 'number'>
export default function Q2Page(props: Props) { return <QuestionPage number={2} {...props} /> }
