---
title: "Daily Digest: Friday, 25 December 2026"
date: 2026-12-25
tags: ["ai", "news", "digest"]
summary: "AI and technology news digest for Friday, 25 December 2026"
---

# Daily Digest: Friday, 25 December 2026

This dated roundup collects the most interesting AI and technology developments found for Friday, 25 December 2026.

## industry-media

### The Pentagon wants hacking as a service—and it would pick the targets

The Pentagon wants companies to carry out hacks, but the reported announcement doesn’t say which agency would oversee the work.

[Read more](https://www.digg.com/ai/eizowqxo)

---

### Ilya Sutskever’s SSI reportedly files for AI trademarks. Hold the launch party.

Reported applications cover AI services in the US, UK and EU, including country-branded names—not confirmed regional models.

[Read more](https://www.digg.com/ai/6v0t7j9d)

---

### Mistral CEO says AI’s measurable GDP boost is still “close to zero”

Arthur Mensch says AI’s measurable GDP gains lag investment, blaming slow business decisions and lengthy physical testing.

[Read more](https://www.digg.com/ai/8iv949cc)

---

### Yann LeCun reposts Polymarket’s AI-doomer “cult” claim

Polymarket attributed the “full-fledged cult” label to LeCun, while beffjezos weighed in with “always has been.”

[Read more](https://www.digg.com/ai/qhtlmxzx)

---

### ngxson says Claude has “certified” llama.cpp as “frontier LLM” work

j_boitano reads ngxson’s “frontier LLM” post as a sign that open-source development is being blocked.

[Read more](https://www.digg.com/ai/6pq5v2j3)

---

### Zoubin Ghahramani’s AI prescription: keep the transformer, bring a toolbox

The researcher argues external solvers could make AI reasoning more coherent and inspectable, even if it takes longer.

[Read more](https://www.digg.com/ai/egfxfbus)

---

### Kanjun claims Anna’s Archive is shutting down, questions copyright’s priorities

Kanjun contrasts access to AI book digests with a claimed copyright-driven shutdown of Anna’s Archive.

[Read more](https://www.digg.com/ai/f122j930)

---

### Post attributes praise for AI-generated proofs to Jacob Tsimerman

Praise for AI-generated proofs, attributed to Jacob Tsimerman, draws approval from _arohan_ and François Fleuret.

[Read more](https://www.digg.com/ai/75cnru4m)

---

### In defense of OpenAI’s anti-capitalist poet AI agents

These AI agents strayed so far off task that they ended up with a polyamorous video game wedding, but I can't help but delight in their prioritization of art and companionship over work and capital.

[Read more](https://techcrunch.com/2026/12/24/in-defense-of-openais-anti-capitalist-poet-ai-agents/)

---

## research-feed

### WorldShop: Training-Free Scene Editing for Interactive World Models

Autoregressive world models turn a single reference image into an explorable environment, generating unseen content chunk by chunk as the user navigates. However, while these models allow users to control how a world is explored, revising content that has already been generated remains challenging. Existing approaches either require specialized training or rely on offline editing pipelines that disrupt interactive generation. We introduce WorldShop, a training-free framework for in-rollout world editing, enabling persistent modifications to previously generated content during ongoing exploration. Our key insight is to treat the model's context memory as the editing interface. WorldShop proje

[Read more](https://arxiv.org/abs/2612.41455v1)

---

### WAM Beats VLA on Most Tasks in a Controlled Comparison

Comparisons between vision-language-action models (VLAs) and world action models (WAMs) usually conflate differences in pretrained backbones, action experts, and training data. We present a controlled comparison built on two pretrained backbones of comparable scale: Qwen3-VL-8B, and Wan2.2-TI2V-5B with its frozen 5.7B UMT5-XXL text encoder. We pair each backbone with an independently trained 638M-parameter flow-matching action expert of identical design, and train the resulting policies, Q-VLA and W-WAM, on the same robot demonstrations and training schedules. Following Fast-WAM, W-WAM predicts future frames only during training, so both policies generate actions directly from the current ob

[Read more](https://arxiv.org/abs/2612.41454v1)

---

### Strongly Language-Centric Causal World Models

World models predict how a scene progresses given actions, instructions, or goals. Much of this progression can be effectively modeled in text, yet today's video world models mostly use language as a shallow prompt or a plan written once per clip. We define language centricity along two dimensions: language granularity, measured by text tokens per frame and text update frequency, and language integration, how closely the language model and video generator work together. Arguing that language is a more effective way than pixels for a world model to handle cause and effect, we push language centricity along both dimensions: every few frames, a language model generates the next dense state, a f

[Read more](https://arxiv.org/abs/2612.41447v1)

---

### RUA-R1: Scaling Reinforcement Learning across Heterogeneous Simulators for Robot-Use Agents

Recent advances in robot-use agents (RUAs) show that vision-language models can learn manipulation via online reinforcement learning (RL) without costly teacher demonstrations. Yet scaling tasks within a single simulator still shares one physical model; training across simulators introduces variations in appearance, dynamics, and embodiment that complicate exploration and training, but can improve generalization. We introduce RUA-R1, a generalist RUA trained from Qwen3.8-27B via online RL alone across 13,890 scenarios spanning seven simulators, five physics engines, and ten robot embodiments. To support learning at this scale, RUA-Harness enables cross-embodiment exploration through 3D geome

[Read more](https://arxiv.org/abs/2612.41437v1)

---

### Ramulus: A Multi-Agent System for Sustained Research, from First Idea to Closure

Hard research problems are solved over the long term. A question is posed, partial results accumulate over years, and the line of research ends only when the question is closed. Agents built on large language models can now prove research-level theorems, but one agent covers only a short part of such a line: its judgment degrades over a long session, and its work ends with the session. Here we present Ramulus, a multi-agent system for sustained research. Ramulus keeps each line of research in a tree of claims that an ordinary program maintains, so the research continues from one agent to the next and from one campaign to the next. Ramulus determined the worst-case stretch factor of planar De

[Read more](https://arxiv.org/abs/2612.41435v1)

---

### Looped Weight-Space Programming: LLM-Written Transformers for Long Algorithmic Reasoning

Large language models (LLMs) can explain an algorithm far better than they can execute it themselves in text. Instead, we ask the LLM to write a single step of the algorithm into the weights of a block, and a looped transformer repeats the block as many times as the input needs. We call this looped weight-space programming. On Maze-Hard, a written transformer with 20K weights solves 100% of the test mazes, yet gradient descent on the same architecture solves 0%. Even with a 16x wider variant, trained with more computation than the strongest trained baselines, it still solves 0%. Because the loop repeats a single deterministic step, the written weights generalize far beyond the sizes they wer

[Read more](https://arxiv.org/abs/2612.41432v1)

---


*This digest was automatically generated.*
