import QuestionPage, { type QuestionPageProps } from './QuestionPage'
import './Q3Page.css'

type Props = Omit<QuestionPageProps, 'number'>
export default function Q3Page(props: Props) { return <QuestionPage number={3} {...props} /> }
