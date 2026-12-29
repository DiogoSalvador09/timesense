# timesense

Gives Claude Code a sense of time between messages: when you sent yours, and how long after its last answer.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/infinity-dark.gif">
  <img src="assets/infinity-light.gif" width="330" alt="An infinity sign made of dots. A streak runs around it while an answer is read, the sign closes when there was time to read it, and it wipes away on reply.">
</picture>

<sub>Close up, with the reading time shortened. In the terminal it is five characters wide and one line tall.</sub>

## The thesis

**How long someone takes to reply can change what their words mean, and a chat model normally never sees it.**

Say you ask for an image prompt of an old cat. The model writes 450 words. You reply: "Do you think this shows that the cat is old?"

That can be a real question or a rhetorical one, and the words alone do not say which. In person, you would know from the pause.

| You replied after | What the time tells the model |
| --- | --- |
| 4 seconds | You have probably not read it all, so this is probably a real question. |
| 3 minutes | You had time to read it, so it could be a hint that something is off. It could also be a real question, or you were making coffee. |

**The evidence is lopsided.** A very fast reply can nearly rule out that you read a long answer. A slow one proves little. So timesense uses speed to avoid assuming criticism, and never uses slowness to assume it.

It also only matters when a message is ambiguous. "This is too big" means the same thing after 4 seconds as after 3 minutes.

## What testing found so far

**No benefit yet.** In a small first test, Claude Sonnet got four questions like the one above in six setups: no timing, a plain instruction with no timing, and two versions of the rules with a 4 second and a 3 minute reply. That was 72 replies, 3 per question in each setup.

The answers were about the same in every setup. Even with no timing, the model treated the question as a real one and answered it plainly. So the problem this was built for did not show up in these examples.

That is a small test on one model with short conversations, so it does not settle the matter. A fair next test needs real, messier moments, a person choosing the better reply without knowing which is which, and the plain instruction as a rival. If one ordinary sentence works as well, the timing is not needed for this.

Two other uses look promising but are untested here: knowing that a message was sent before the final answer appeared, and rechecking facts after hours away.

## How it works

1. timesense records when an answer began to appear, when it finished, and how many words it has.
2. When you send a message, it adds one line that Claude reads and you do not see:

   ```
   [timing] Sent 2026-12-29 14:32:10, 6s after your 450-word answer finished and 21s after it began to appear.
   ```

3. A short set of rules in the system prompt says how to use it:
   - **Only for ambiguous messages:** a clear request or complaint means what it says at any speed.
   - **Too fast to have read it:** treat a question as a plain question, and do not assume criticism.
   - **Enough time to read it:** this proves little, so answer honestly and offer a fix if there is a problem.
   - **Hours later:** recheck what may have changed.
   - **Always:** check the work itself before answering, and never agree or disagree because of the timing.

Messages sent while Claude is still working, and answers you interrupted, are labelled as such.

## The loop

A small infinity sign made of braille dots floats at the right, just above the prompt, with a small counter beside it.

- **While you read:** a streak runs around it.
- **When there was time to read the answer,** at 240 words a minute: the streak closes into the full sign and holds still.
- **When you reply:** it wipes away, and the counter stops at your reply time.

It is one line tall because terminals leave a gap between lines that would cut a taller drawing in two. It takes no line of its own and never draws over text. It needs the fullscreen terminal layout or the desktop app. With reduced motion on, the streak does not run.

## Install

You need a version of Claude Code that supports function hooks. It was built and tested on 2.1.354.

At the prompt of a terminal session:

```
/plugin install timesense --marketplace DiogoSalvador09/timesense
```

Answer `y` to add the marketplace, then choose a scope. Or from a shell:

```
claude plugin marketplace add DiogoSalvador09/timesense
claude plugin install timesense@timesense
```

## Privacy

timesense makes no network requests of its own. It keeps five values with the conversation: when the last answer began and ended, its word count, whether it was interrupted, and when you replied. It does not store your messages. The timing line is sent to the model as part of your prompt.

## Limits

- The gap includes typing or dictating, not only reading.
- It cannot tell reading from being away from the screen, or skimming from not reading.
- Someone can react to the first line, or to a picture, long before reading everything. The rules say so, but the model has to notice.
- 240 words a minute is an average. Code, tables and second languages are slower, and skimming is faster.
- In some sessions the text reaches the plugin all at once, so it cannot tell when the answer began to appear and leaves that part out.
- Only the final message of a turn is counted, not text shown between tool calls.
- It gives the model more information. It does not retrain it.

## Related work

- [Your LLM Agents are Temporally Blind](https://arxiv.org/abs/2510.23853) studies agents that ignore the time passing between messages when deciding whether to call a tool. It found that prompting alone helped most models only a little. timesense relies on prompting, so that is a reason to test it properly.
- [Discrete Minds in a Continuous World](https://arxiv.org/abs/2506.05790) asks whether language models know that time passes.
- [TIME](https://arxiv.org/abs/2601.05300) puts time tags on conversation turns.

These look at time passing in general. timesense looks at one narrower thing: whether the person had time to read.

## Development

```
claude --plugin-dir .
claude plugin validate .
claude plugin test .
```

| File | What it does |
| --- | --- |
| `hooks/register.tsx` | Records answers, adds the timing line and the rules |
| `hooks/timing.ts` | Durations, word counts and the text Claude reads |
| `hooks/infinity.tsx` | The infinity sign |

## Licence

MIT
