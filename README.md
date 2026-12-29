# timesense

Gives Claude Code a sense of time between messages: when you sent yours, and how long after its last answer.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/dots-dark.gif">
  <img src="assets/dots-light.gif" width="850" alt="A row of dots grows from left to right while an answer is read, ripples once when full, then shrinks when the reply is sent.">
</picture>

<sub>The dots for a 30-word answer, at real speed.</sub>

## The thesis

**How long someone takes to reply changes what their words mean, and a chat model normally never sees it.**

Say you ask for an image prompt of an old cat. The model writes 450 words. You reply: "Do you think this shows that the cat is old?"

That can be a real question or a rhetorical one, and the words alone do not say which.

| You replied after | What you probably mean |
| --- | --- |
| 4 seconds | A real question: "I haven't read it yet. Does it show that?" |
| 3 minutes | A rhetorical one: "I read it, and I don't think it does." |

In person, you would know from the pause. A model only gets the text, so it has to guess, and it can guess wrong both ways: rewriting something that was fine, or answering "yes, it does" to someone who was pointing out a problem. Knowing when you replied gives it a way to tell the two apart.

The useful signal is the gap **compared with the length of the answer**. A fast reply to one line means nothing. A fast reply to 450 words means it was probably not all read.

This is an idea under test, not a proven result. See [What is not proven](#what-is-not-proven).

## How it works

1. When Claude finishes, timesense records the time and the number of words in the answer.
2. When you send a message, it adds one line that Claude reads and you do not see:

   ```
   [timing] Sent 2026-12-29 14:32:10, 6s after your 450-word answer finished.
   ```

3. A short set of rules in the system prompt says how to use it:
   - **Too fast to have read it:** treat a question as a plain question, and do not change the work because of it.
   - **Enough time to read it:** a question may point at a real problem, so check.
   - **Hours later:** recap in a line if useful, and recheck what may have changed.
   - Your words always outweigh the timing, and Claude does not comment on your speed.

Messages sent while Claude is still working, and answers you interrupted, are labelled as such.

## The dots

Above the prompt, halftone dots grow from left to right at 240 words a minute. They ripple once when a typical reader would be done, and shrink away when you reply. Answers under 30 words show no dots. If you have reduced motion turned on, the ripple and wave are left out.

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

timesense makes no network requests of its own. It keeps four values with the conversation: when the last answer ended, its word count, whether it was interrupted, and when you replied. It does not store your messages. The timing line is sent to the model as part of your prompt.

## Limits

- The gap includes typing or dictating, not only reading.
- It cannot tell reading from being away from the screen, or skimming from not reading.
- You can start reading while the answer is still being written, which makes the gap look shorter.
- It gives the model more information. It does not retrain it.

## What is not proven

The mechanism works. Whether it makes answers better has not been measured yet. The fair test is to replay the same moments with and without the timing line and have someone choose the better answer without knowing which is which.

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
| `hooks/bar.tsx` | The dots |

## Licence

MIT
