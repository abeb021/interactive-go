import { append, chapter, prepend, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go08Channels: ChapterSpec = chapter(
  'go-08-channels',
  {
    order: 8,
    level: 'runtime',
    concept: 'Channels',
    title: 'Channels and communication',
    subtitle: 'Coordinate goroutines with unbuffered and buffered channels, close semantics, select and clear ownership rules.',
    minutes: 13,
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
A channel is a typed conduit for communication between goroutines. \`make(chan T)\` creates an unbuffered channel with no storage: a send blocks until a receiver is ready, and a receive blocks until a sender is ready. Both sides proceed together in a rendezvous.

A completed send happens-before the corresponding receive, so values sent over a channel are safely published to the receiver without extra locking. Use channels to transfer ownership of values and to signal between goroutines.

- Unbuffered send and receive both block until the other side is ready
- Channel operations establish happens-before relationships
- Use channels to hand off values and coordinate goroutines

> Channels are represented by the runtime hchan structure containing a lock, send and receive wait queues of sudog entries, and an optional ring buffer. When a receiver is already waiting, the sender can copy directly into the receiver instead of buffering.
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
            at: 'channel is a typed conduit',
            focus: ['ch := make(chan string)'],
            cursor: 'make(chan string)',
            note: 'A channel is a typed conduit. With no buffer size it has no storage: it is purely a rendezvous point.',
          },
          {
            at: 'send blocks',
            focus: ['ch <- "ready" // blocks until main receives'],
            cursor: 'ch <- "ready"',
            tone: 'warn',
            note: 'The sender blocks at ch <- "ready" until a receiver is ready. The send has not completed yet.',
          },
          {
            at: 'receive blocks',
            focus: ['msg := <-ch // send completes when receive happens'],
            cursor: 'msg := <-ch',
            note: 'The receive blocks until a sender is ready. When both meet, the value is handed directly across and both goroutines continue.',
          },
          {
            at: 'happens-before',
            focus: ['ch <- "ready"', 'msg := <-ch'],
            cursor: 'send completes when receive happens',
            tone: 'ok',
            note: 'A completed send happens-before the matching receive, so "ready" is safely published to the receiver without extra locking.',
          },
          {
            at: 'transfer ownership',
            focus: ['go func() {', 'msg := <-ch', 'fmt.Println(msg)'],
            cursor: 'fmt.Println(msg)',
            note: 'Use channels to transfer ownership of values and to signal between goroutines.',
          },
          {
            at: 'hchan',
            focus: 'all',
            tone: 'info',
            note: 'The runtime hchan holds a lock, sendq/recvq queues of sudog entries and an optional ring buffer. A waiting receiver lets the sender copy straight into the receiver.',
          },
        ],
      },
    }),
    section('buffered-channels-decouple-send-and-receiv', {
      title: 'Buffered channels decouple send and receive',
      kicker: 'Buffering',
      transcript: `
\`make(chan T, n)\` creates a channel with room for \`n\` values in a ring buffer. Sends succeed while space remains and block only when full; receives take buffered values and block only when empty. Buffering absorbs bursts and decouples producer and consumer timing.

\`len(ch)\` reports queued elements and \`cap(ch)\` the buffer size, but avoid using them as synchronization primitives because another goroutine can change the state immediately after you read it. A full buffer applies backpressure to producers, which is often desirable.

- Buffered sends block only when the buffer is full
- Buffered receives block only when the buffer is empty
- len and cap are snapshots, not synchronization

> A buffered channel does not make a program concurrent by itself; it only lets a bounded number of values wait. Unbounded queues built from unbounded slices trade memory risk for blocking.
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
            at: 'make(chan T, n)',
            focus: ['jobs := make(chan int, 3)'],
            cursor: 'make(chan int, 3)',
            note: 'Capacity 3 creates a ring buffer that can hold three values. Buffering decouples producer and consumer timing.',
          },
          {
            at: 'Sends succeed',
            focus: ['jobs <- 1', 'jobs <- 2', 'fmt.Println(len(jobs), cap(jobs)) // 2 3'],
            cursor: 'jobs <- 1',
            tone: 'ok',
            note: 'Both sends fit without a receiver: len is 2, cap is 3, and the producer did not block.',
          },
          {
            at: 'only when full',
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
            note: 'Sends block only when the buffer is full. That backpressure on the producer is often exactly what you want.',
          },
          {
            at: 'receives take buffered values',
            focus: ['fmt.Println(<-jobs) // 1', 'fmt.Println(len(jobs)) // 1'],
            cursor: 'fmt.Println(<-jobs)',
            tone: 'ok',
            note: 'Receives take buffered values in FIFO order and block only when the buffer is empty.',
          },
          {
            at: 'len(ch)',
            focus: ['fmt.Println(len(jobs), cap(jobs)) // 2 3', 'fmt.Println(len(jobs)) // 1'],
            cursor: 'len(jobs)',
            tone: 'warn',
            note: 'len and cap are snapshots. Another goroutine can change the state immediately after you read it, so never use them as synchronization.',
          },
          {
            at: 'Unbounded queues',
            focus: 'all',
            tone: 'info',
            note: 'A buffered channel lets only a bounded number of values wait. Unbounded queues built from slices trade memory risk for blocking.',
          },
        ],
      },
    }),
    section('closing-and-ranging-over-channels', {
      title: 'Closing and ranging over channels',
      kicker: 'Close semantics',
      transcript: `
\`close(ch)\` marks a channel as closed. Receivers drain any buffered values first, then receive the zero value immediately with \`ok\` set to false. The \`for v := range ch\` loop receives until the channel is closed and drained, then exits.

Only the sending side should close a channel, and only when no more sends will occur. Sending on a closed channel panics, closing a closed channel panics, and closing a nil channel panics. Closing acts as a broadcast signal, which makes it useful for a \`done\` channel that releases many waiters.

- Only senders close channels, never receivers
- Range over a channel exits after close and draining
- Receiving from a closed channel yields a zero value with ok false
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
            note: 'close(ch) marks the channel closed. Buffered values 1 and 2 stay available for receivers to drain.',
          },
          {
            at: 'drain',
            focus: ['for v := range ch {', 'fmt.Println(v) // 1, then 2', '}'],
            cursor: 'range ch',
            tone: 'ok',
            note: 'range drains buffered values first — printing 1 then 2 — and exits only once the channel is both closed and empty.',
          },
          {
            at: 'zero value immediately',
            focus: ['v, ok := <-ch // 0, false: closed and drained', '_ = v', '_ = ok'],
            cursor: 'ok',
            note: 'After close and drain, a receive completes immediately with the zero value (0) and ok == false.',
          },
          {
            at: 'Only the sending side',
            focus: ['ch <- 1', 'ch <- 2', 'close(ch)'],
            cursor: 'close(ch)',
            tone: 'warn',
            note: 'Only the sending side should close a channel, and only when no more sends will occur.',
          },
          {
            at: 'panics',
            edit: [
              append(
                '',
                '// ch <- 3   // panic: send on closed channel',
                '// close(ch) // panic: close of closed channel',
                '// var nilCh chan int; close(nilCh) // panic: close of nil channel',
              ),
            ],
            focus: ['panic: send on closed channel', 'panic: close of closed channel', 'panic: close of nil channel'],
            cursor: 'panic: send on closed channel',
            tone: 'err',
            note: 'Sending on a closed channel, closing a closed channel and closing a nil channel all panic at runtime.',
          },
          {
            at: 'broadcast signal',
            edit: [
              append(
                '',
                'done := make(chan struct{})',
                'close(done) // broadcast: every receiver waiting on done unblocks',
              ),
            ],
            focus: ['done := make(chan struct{})', 'close(done) // broadcast'],
            cursor: 'broadcast',
            tone: 'ok',
            note: 'Closing is a broadcast signal: every waiter on done wakes up. That is the idiomatic way to release many goroutines at once.',
          },
        ],
      },
    }),
    section('nil-channels-and-select', {
      title: 'nil channels and select',
      kicker: 'Multiplexing',
      transcript: `
A nil channel blocks forever on both send and receive. That sounds useless until you use \`select\`: a nil channel case is never chosen, so assigning a channel variable to nil effectively disables that case for the current iteration.

\`select\` waits until one or more cases can proceed, then picks one ready case pseudorandomly. Adding \`default\` makes the select non-blocking. Use \`select\` with \`ctx.Done()\` or a timer channel for cancellation and timeouts, and avoid \`time.After\` in long loops because each call allocates a timer.

- select picks pseudorandomly among ready cases
- A nil channel is disabled in select, useful for toggling cases
- Use default for non-blocking checks and context for cancellation

> The runtime select implementation polls cases in a randomized order, then locks involved channels in a deterministic address order to avoid deadlocks with concurrent selects.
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
            note: 'A nil channel blocks forever on both send and receive. Keep that in mind for the select trick coming next.',
          },
          {
            at: 'select',
            focus: ['select {', 'case msg := <-in:', 'case <-ctx.Done():', 'default:'],
            cursor: 'select {',
            note: 'select waits until one or more cases can proceed, then picks one ready case.',
          },
          {
            at: 'nil channel case',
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
            note: 'A nil channel case is never chosen. Assigning a channel variable to nil disables that case for the current iteration.',
          },
          {
            at: 'pseudorandomly',
            focus: ['select {', 'case msg := <-in:', 'case <-ctx.Done():'],
            cursor: 'select {',
            tone: 'info',
            note: 'When several cases are ready, select chooses one pseudorandomly, so no case can starve.',
          },
          {
            at: 'default',
            focus: ['default:', '// no channel ready right now'],
            cursor: 'default:',
            tone: 'ok',
            note: 'Adding default makes the select non-blocking: default runs immediately when no case is ready.',
          },
          {
            at: 'ctx.Done()',
            focus: ['case <-ctx.Done():', 'return ctx.Err()'],
            cursor: 'ctx.Done()',
            note: 'Use select with ctx.Done() or a timer channel for cancellation and timeouts.',
          },
          {
            at: 'time.After',
            edit: [
              append('', '// avoid time.After in long loops: every call allocates a new timer'),
            ],
            focus: ['avoid time.After in long loops'],
            cursor: 'time.After',
            tone: 'warn',
            note: 'time.After allocates a timer on every call. In a long loop, use a time.Timer and reset it instead.',
          },
          {
            at: 'address order',
            focus: 'all',
            tone: 'info',
            note: 'select polls cases in randomized order, then locks the involved channels in a deterministic address order to avoid deadlocks between concurrent selects.',
          },
        ],
      },
    }),
    section('channel-directions-and-ownership', {
      title: 'Channel directions and ownership',
      kicker: 'Ownership',
      transcript: `
Channel types can be directional: \`chan<- T\` is send-only and \`<-chan T\` is receive-only. Functions should declare the direction they need, which documents intent and prevents accidental sends or closes on receive-only channels.

A simple ownership rule prevents most channel bugs: the goroutine that creates and sends on a channel closes it, and receivers never close it. Constructors often return a receive-only channel whose producer goroutine is responsible for closing it when done.

- Use chan<- and <-chan in function signatures to express direction
- The sender owns the channel and closes it when finished
- Receivers should never close an input channel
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
            at: 'chan<- T',
            edit: [
              append(
                '',
                'func sendOnly(out chan<- int) { out <- 1 } // send-only',
                'func recvOnly(in <-chan int)  { <-in }     // receive-only',
              ),
            ],
            focus: ['func sendOnly(out chan<- int)', 'func recvOnly(in <-chan int)'],
            cursor: 'chan<- int',
            note: 'chan<- T is send-only; <-chan T is receive-only. Declaring the direction documents intent and prevents misuse.',
          },
          {
            at: 'Functions should declare',
            focus: ['func produce(nums ...int) <-chan int'],
            cursor: '<-chan int',
            note: 'produce returns a receive-only channel. Callers can receive and range, but cannot send or close it.',
          },
          {
            at: 'ownership rule',
            focus: ['out := make(chan int)', 'defer close(out)', 'return out'],
            cursor: 'defer close(out)',
            tone: 'ok',
            note: 'The goroutine that creates and sends on the channel closes it. defer close(out) runs after the loop finishes sending.',
          },
          {
            at: 'Constructors often return',
            edit: [
              append(
                '',
                'func consume() {',
                '\tfor n := range produce(1, 2, 3) {',
                '\t\tfmt.Println(n) // 1 2 3, then range exits when produce closes out',
                '\t}',
                '}',
              ),
            ],
            focus: ['for n := range produce(1, 2, 3)', 'then range exits when produce closes out'],
            cursor: 'range produce(1, 2, 3)',
            tone: 'ok',
            note: 'The receiver ranges until the producer closes the channel. Ownership of closing stays with the sender.',
          },
          {
            at: 'Receivers should never close',
            focus: ['out <- n', 'defer close(out)'],
            cursor: 'defer close(out)',
            tone: 'warn',
            note: 'A receiver closing an input channel could make another sender panic. Only the sender closes.',
          },
        ],
      },
    }),
    section('deadlock-detection-and-when-not-to-use-cha', {
      title: 'Deadlock detection and when not to use channels',
      kicker: 'Deadlocks',
      transcript: `
The runtime detects a deadlock only when every goroutine is blocked and no timer or network poller can wake anyone. In that case it prints "fatal error: all goroutines are asleep - deadlock!" and exits. A single blocked goroutine with another sleeping or runnable goroutine is a leak, not a detected deadlock.

Channels are the right tool for coordination, ownership transfer, pipelines and signaling. For protecting shared mutable state, a mutex is usually clearer and faster. Do not force every interaction into a channel; choose the simplest primitive that makes the invariants obvious.

- Deadlock detection requires all goroutines to be blocked
- A single blocked send with other runnable goroutines leaks instead
- Use channels for coordination and mutexes for shared state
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
            at: 'runtime detects a deadlock',
            focus: ['func main()', 'ch := make(chan int)', 'ch <- 1 // fatal error: all goroutines are asleep - deadlock!'],
            cursor: 'ch <- 1',
            tone: 'err',
            note: 'The only goroutine sends on an unbuffered channel with no receiver. Every goroutine is blocked and nothing can wake them, so the runtime aborts.',
          },
          {
            at: 'single blocked goroutine',
            code: `
func main() {
	ch := make(chan int)
	go func() {
		ch <- 1 // blocks forever: nobody receives
	}()
	time.Sleep(10 * time.Second) // main sleeps, so no global deadlock is reported
}
            `,
            focus: ['ch <- 1 // blocks forever: nobody receives', 'time.Sleep(10 * time.Second)'],
            cursor: 'time.Sleep(10 * time.Second)',
            tone: 'warn',
            note: 'The blocked sender is not alone: main is sleeping (or has exited). The runtime sees no global deadlock, so this is a goroutine leak instead.',
          },
          {
            at: 'Channels are the right tool',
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
            note: 'Channels coordinate goroutines; mutexes protect shared mutable state. A mutex is usually clearer and faster for shared counters and maps.',
          },
          {
            at: 'Do not force',
            focus: 'all',
            tone: 'info',
            note: 'Choose the simplest primitive that makes the invariants obvious — channels for coordination, mutexes for state, contexts for cancellation.',
          },
          {
            at: 'single blocked send',
            focus: ['ch <- 1 // blocks forever: nobody receives'],
            cursor: 'blocks forever',
            tone: 'warn',
            note: 'A single blocked send with other runnable goroutines is a leak, not a detected deadlock. Look for it with a goroutine profile.',
          },
        ],
      },
    }),
  ],
);
