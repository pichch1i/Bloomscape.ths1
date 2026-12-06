import QuestionPage, { type QuestionPageProps } from './QuestionPage'
import './Q7Page.css'

type Props = Omit<QuestionPageProps, 'number'>
export default function Q7Page(props: Props) { return <QuestionPage number={7} {...props} /> }
