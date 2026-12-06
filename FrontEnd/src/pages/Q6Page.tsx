import QuestionPage, { type QuestionPageProps } from './QuestionPage'
import './Q6Page.css'

type Props = Omit<QuestionPageProps, 'number'>
export default function Q6Page(props: Props) { return <QuestionPage number={6} {...props} /> }
