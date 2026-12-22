export const ANSWER = 'answer'

/** For a button that goes away when it is used: the news is in the answer. */
export const focusAnswer = () => document.getElementById(ANSWER)?.focus({ preventScroll: true })
