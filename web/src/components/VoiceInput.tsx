import { useEffect, useRef, useState } from 'react'
import { Mic, Square } from 'lucide-react'

/** The browser's own speech recognition (Chrome, Edge, Safari). Nothing is sent to our server until the planner sends the text. */
interface Recognition {
  lang: string; interimResults: boolean; continuous: boolean
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void; stop(): void; abort(): void
}
type RecognitionClass = new () => Recognition

function recognitionClass(): RecognitionClass | undefined {
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

const PROBLEMS: Record<string, string> = {
  'not-allowed': 'Allow the microphone to use voice input.',
  'service-not-allowed': 'Allow the microphone to use voice input.',
  'no-speech': "I didn't hear anything. Try again.",
  'audio-capture': 'No microphone was found.',
  network: "Voice input couldn't reach your browser's speech service on this network. Try another network or browser, or type your request.",
}

/** A microphone button that adds what is said to a text box. Hidden where the browser can't do it. */
export function VoiceInput({ onText, disabled, label = 'Speak your request' }: {
  onText: (spoken: string) => void; disabled?: boolean; label?: string
}) {
  const [listening, setListening] = useState(false)
  const [heard, setHeard] = useState('')
  const [problem, setProblem] = useState('')
  const recognition = useRef<Recognition | null>(null)
  const supported = !!recognitionClass()
  useEffect(() => () => recognition.current?.abort(), [])
  if (!supported) return null

  function start() {
    const Speech = recognitionClass()!
    const r = new Speech()
    r.lang = 'en-IN' // Indian English, which also writes Hinglish in Latin letters for the reader
    r.interimResults = true
    r.continuous = false
    r.onresult = e => {
      let interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const said = e.results[i][0].transcript.trim()
        if (e.results[i].isFinal) { if (said) onText(said) } else interim += said + ' '
      }
      setHeard(interim.trim())
    }
    r.onerror = e => setProblem(PROBLEMS[e.error] ?? (e.error === 'aborted' ? '' : "Voice input stopped. Type the request instead."))
    r.onend = () => { setListening(false); setHeard('') }
    recognition.current = r
    setProblem('')
    setListening(true)
    try { r.start() } catch { setListening(false) }
  }

  return <span className="voice-input">
    <button type="button" className={'quiet voice-button' + (listening ? ' listening' : '')} disabled={disabled}
      aria-pressed={listening} aria-label={listening ? 'Stop listening' : label} title={listening ? 'Stop listening' : label}
      onClick={() => listening ? recognition.current?.stop() : start()}>
      {listening ? <Square/> : <Mic/>}<span>{listening ? 'Stop' : 'Speak'}</span>
    </button>
    <small role="status" className={problem ? 'voice-problem' : ''}>{problem || (listening ? (heard ? '“' + heard + '…”' : 'Listening…') : '')}</small>
  </span>
}
