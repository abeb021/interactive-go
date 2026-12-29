import { append, chapter, prepend, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go08Channels: ChapterSpec = chapter(
  'go-08-channels',
  {
    order: 8,
    level: 'runtime',
    concept: 'Channels',
    title: 'Channels and communication',
    subtitle: 'Hand values between goroutines, and know when they block.',
    minutes: 8,
    objectives: [
      'Choose between unbuffered rendezvous and buffered queues and explain their blocking behavior.',
      'Use close, range, nil channels and select correctly, including timeouts and cancellation.',
      'Apply channel direction and ownership patterns and interpret deadlock detection.',
    ],
    labId: 'channels',
    checkpoint: {
      question: 'A buffered channel has two values queued and is then closed. What does `v, ok := <-ch` return after all buffered values have been read?',
      options: [
        'It blocks forever until another value is sent',
        'It panics because the channel is closed',
        'It returns the zero value for T and ok == false immediately',
        'It returns the last value that was sent with ok == true',
      ],
      answer: 2,
      explanation: 'Once a closed channel is drained, receives complete immediately with the zero value of the element type and ok == false. The comma-ok form is how receivers detect the closed state.',
    },
  },
  [
    section('unbuffered-channels-rendezvous', {
      title: 'Unbuffered channels rendezvous',
      kicker: 'Rendezvous',
      transcript: `
An unbuffered channel has no storage. A send waits for a receiver; a receive waits for a sender. When they meet, the value passes directly and both sides continue.
      `,
      code: {
        label: 'unbuffered handoff',
        initial: `
ch := make(chan string)
go func() {
	ch <- "ready" // blocks until main receives
}()

msg := <-ch // send completes when receive happens
fmt.Println(msg) // ready
        `,
        steps: [
          {
            at: 'send',
            focus: ['ch <- "ready" // blocks until main receives'],
            cursor: 'ch <- "ready"',
            tone: 'warn',
            note: 'The sender blocks until a receiver shows up.',
          },
          {
            at: 'receive',
            focus: ['msg := <-ch // send completes when receive happens'],
            cursor: 'msg := <-ch',
            note: 'The receiver blocks until a sender is ready.',
          },
          {
            at: 'passes directly',
            focus: ['ch <- "ready"', 'msg := <-ch', 'fmt.Println(msg)'],
            cursor: 'send completes when receive happens',
            tone: 'ok',
            note: 'A rendezvous. Both sides continue.',
          },
        ],
      },
    }),
    section('buffered-channels-decouple-send-and-receiv', {
      title: 'Buffered channels decouple send and receive',
      kicker: 'Buffering',
      transcript: `
A buffered channel holds up to \`cap\` values, so a sender can run ahead. It blocks only when the buffer is full; a receiver blocks only when it's empty. Buffer size is backpressure.
      `,
      code: {
        label: 'buffered queue',
        initial: `
jobs := make(chan int, 3)
jobs <- 1
jobs <- 2
fmt.Println(len(jobs), cap(jobs)) // 2 3

fmt.Println(<-jobs) // 1
fmt.Println(len(jobs)) // 1
        `,
        steps: [
          {
            at: 'buffered',
            focus: ['jobs := make(chan int, 3)'],
            cursor: 'make(chan int, 3)',
            note: 'Room for three values.',
          },
          {
            at: 'full',
            edit: [
              append(
                '',
                'jobs <- 3 // buffer full: len 3, cap 3',
                '// jobs <- 4 // blocks until a receiver frees a slot',
              ),
            ],
            focus: ['jobs <- 3 // buffer full', '// jobs <- 4 // blocks until a receiver frees a slot'],
            cursor: 'blocks until a receiver frees a slot',
            tone: 'warn',
            note: 'A full buffer makes the sender wait.',
          },
          {
            at: 'empty',
            focus: ['fmt.Println(<-jobs) // 1', 'fmt.Println(len(jobs)) // 1'],
            cursor: 'fmt.Println(<-jobs)',
            tone: 'ok',
            note: 'A receiver takes buffered values, then waits when empty.',
          },
        ],
      },
    }),
    section('closing-and-ranging-over-channels', {
      title: 'Closing and ranging over channels',
      kicker: 'Close semantics',
      transcript: `
\`close(ch)\` says “no more sends”. Receivers drain what's buffered, then get the zero value with \`ok == false\`. \`range\` stops for you. Only the sender should close.
      `,
      code: {
        label: 'close and range',
        initial: `
ch := make(chan int, 2)
ch <- 1
ch <- 2
close(ch)

for v := range ch {
	fmt.Println(v) // 1, then 2
}

v, ok := <-ch // 0, false: closed and drained
_ = v
_ = ok
        `,
        steps: [
          {
            at: 'close(ch)',
            focus: ['ch <- 1', 'ch <- 2', 'close(ch)'],
            cursor: 'close(ch)',
            note: 'No more sends. Buffered values remain.',
          },
          {
            at: 'ok == false',
            focus: ['for v := range ch {', 'fmt.Println(v) // 1, then 2', '}', 'v, ok := <-ch // 0, false: closed and drained'],
            cursor: 'ok',
            note: 'Closed and drained: zero value, ok false.',
          },
          {
            at: 'range',
            focus: ['for v := range ch {', 'fmt.Println(v) // 1, then 2', '}'],
            cursor: 'range ch',
            tone: 'ok',
            note: 'Drains 1 and 2, then exits.',
          },
          {
            at: 'sender',
            edit: [
              append(
                '',
                '// ch <- 3   // panic: send on closed channel',
                '// close(ch) // panic: close of closed channel',
              ),
            ],
            focus: ['panic: send on closed channel', 'panic: close of closed channel'],
            cursor: 'send on closed channel',
            tone: 'err',
            note: 'Only the sender closes, and only once.',
          },
        ],
      },
    }),
    section('nil-channels-and-select', {
      title: 'nil channels and select',
      kicker: 'Multiplexing',
      transcript: `
A nil channel blocks forever. That's a feature with \`select\`: a nil case is never chosen, so you can switch a case off. \`select\` waits for any ready case, then picks one at random; \`default\` makes it non-blocking.
      `,
      code: {
        label: 'select with cancellation and default',
        initial: `
select {
case msg := <-in:
	handle(msg)
case <-ctx.Done():
	return ctx.Err()
default:
	// no channel ready right now
}
        `,
        steps: [
          {
            at: 'nil channel',
            edit: [prepend('var nilCh chan int // send and receive block forever', '')],
            focus: ['var nilCh chan int'],
            cursor: 'block forever',
            tone: 'warn',
            note: 'A nil channel never succeeds.',
          },
          {
            at: 'select',
            edit: [
              append(
                '',
                'var updates <-chan int // nil: this case is disabled',
                'select {',
                'case msg := <-in:',
                '\thandle(msg)',
                'case v := <-updates: // never chosen while updates == nil',
                '\thandleUpdate(v)',
                '}',
              ),
            ],
            focus: ['var updates <-chan int', 'case v := <-updates: // never chosen while updates == nil'],
            cursor: 'never chosen while updates == nil',
            tone: 'ok',
            note: 'A nil case is never picked.',
          },
          {
            at: 'default',
            focus: ['default:', '// no channel ready right now', 'select {'],
            cursor: 'default:',
            note: 'default runs immediately when nothing is ready.',
          },
        ],
      },
    }),
    section('channel-directions-and-ownership', {
      title: 'Channel directions and ownership',
      kicker: 'Ownership',
      transcript: `
Channel types can be directional: \`chan<-\` sends, \`<-chan\` receives. Put the direction in your function signatures. And remember who owns the channel: the sender closes it.
      `,
      code: {
        label: 'producer owns and closes the channel',
        initial: `
func produce(nums ...int) <-chan int {
	out := make(chan int)
	go func() {
		defer close(out)
		for _, n := range nums {
			out <- n
		}
	}()
	return out
}
        `,
        steps: [
          {
            at: 'directional',
            edit: [
              append(
                '',
                'func sendOnly(out chan<- int) { out <- 1 } // send-only',
                'func recvOnly(in <-chan int)  { <-in }     // receive-only',
              ),
            ],
            focus: ['func sendOnly(out chan<- int)', 'func recvOnly(in <-chan int)'],
            cursor: 'chan<- int',
            note: 'Direction belongs in the signature.',
          },
          {
            at: 'signatures',
            focus: ['func produce(nums ...int) <-chan int', 'return out'],
            cursor: '<-chan int',
            note: 'Callers can receive, but not send or close.',
          },
          {
            at: 'sender closes',
            focus: ['out := make(chan int)', 'defer close(out)', 'return out'],
            cursor: 'defer close(out)',
            tone: 'ok',
            note: 'The producer closes out when it finishes sending.',
          },
        ],
      },
    }),
    section('deadlock-detection-and-when-not-to-use-cha', {
      title: 'Deadlock detection and when not to use channels',
      kicker: 'Deadlocks',
      transcript: `
The runtime shouts “deadlock” only when every goroutine is asleep. One blocked goroutine beside a sleeping main is just a leak. Use channels to coordinate; use a mutex to guard shared state.
      `,
      code: {
        label: 'detected deadlock',
        initial: `
func main() {
	ch := make(chan int)
	ch <- 1 // fatal error: all goroutines are asleep - deadlock!
}
        `,
        steps: [
          {
            at: 'deadlock',
            focus: ['func main()', 'ch := make(chan int)', 'ch <- 1 // fatal error: all goroutines are asleep - deadlock!'],
            cursor: 'ch <- 1',
            tone: 'err',
            note: 'Every goroutine is blocked. The runtime aborts.',
          },
          {
            at: 'leak',
            code: `
func main() {
	ch := make(chan int)
	go func() {
		ch <- 1 // blocks forever: nobody receives
	}()
	time.Sleep(10 * time.Second) // main sleeps: no global deadlock reported
}
            `,
            focus: ['ch <- 1 // blocks forever: nobody receives', 'time.Sleep(10 * time.Second)'],
            cursor: 'time.Sleep(10 * time.Second)',
            tone: 'warn',
            note: 'Main is sleeping, so the runtime stays quiet. The goroutine leaks.',
          },
          {
            at: 'mutex',
            edit: [
              append(
                '',
                '// coordination, ownership transfer, pipelines, signaling → channels',
                '// protecting shared mutable state                      → sync.Mutex',
              ),
            ],
            focus: ['coordination, ownership transfer', 'sync.Mutex'],
            cursor: 'sync.Mutex',
            tone: 'ok',
            note: 'Channels for coordination. Mutexes for shared state.',
          },
        ],
      },
    }),
  ],
);
