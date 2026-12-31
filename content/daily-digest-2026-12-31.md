---
title: "Daily Digest: Thursday, 31 December 2026"
date: 2026-12-31
tags: ["ai", "news", "digest"]
summary: "AI and technology news digest for Thursday, 31 December 2026"
---

# Daily Digest: Thursday, 31 December 2026

This dated roundup collects the most interesting AI and technology developments found for Thursday, 31 December 2026.

## industry-media

### Suhail shares claim of silent Gemini Neon fallback to Flash Lite

Nerfcheck calls Gemini 4 Neon “nerfed,” citing reduced capability, refusals and 1.8 times its usual reports.

[Read more](https://www.digg.com/ai/1w6lb6gu)

---

### thdxr says Opus wouldn't store Anthropic jokes. Tough crowd.

thdxr says Opus refused to store Dario or Anthropic jokes in a Slack workflow; the account remains unverified.

[Read more](https://www.digg.com/ai/91v6b8s7)

---

### Qwen-Image-3.5 promises marathon edits; Audio 4 Live takes a beat

Qwen-Image-3.5 accepts up to 10 reference images; Alibaba’s voice alpha pairs reported benchmark gains with higher input-audio costs.

[Read more](https://www.digg.com/ai/q10e8jmq)

---

### Qwen-Audio-4-ASR tops non-streaming AA-WER Index by a whisker, Artificial Analysis reports

Qwen says its new Audio-4 lineup covers live voice interaction, speech recognition and controllable speech generation.

[Read more](https://www.digg.com/ai/0q6jmeoi)

---

### Asmongold’s game jam pitch: Over $100,000 in prizes and a jab at Concord

Asmongold says his Initiative Game Jam runs January 1–28 and welcomes all developers, team sizes and tools.

[Read more](https://www.digg.com/ai/2g1ztnjb)

---

### GoldenEye 007 gets an Opus 5.6 facelift, creator says

The creator says the original N64 ROM still runs underneath the graphics overhaul, keeping gameplay unchanged.

[Read more](https://www.digg.com/ai/hhvfs7hb)

---

### @thsottiaux says the ‘last reset of the year’ already had a sequel scheduled

An apology-style post teases another usage-limit reset; Yuchenj_UW calls it trolling, but exact timing and eligibility remain unspecified.

[Read more](https://www.digg.com/ai/66xthdgr)

---

### Gary Marcus calls Cybercab’s “full” self-driving “a joke”

Cybercab tops out at 50 mph and avoids highways and heavy rain, Gary Marcus says.

[Read more](https://www.digg.com/ai/z7dhf1i6)

---

## research-feed

### AnthroVLA: Towards Human-Like Whole-Body Intelligence

Humanoid loco-manipulation systems have steadily improved in task success, yet on real robots their motion often remains jerky, pauses between action chunks, and deviates from the planned trajectory during locomotion. Humans, in contrast, show whole-body intelligence (WBI): spatially, they coordinate the whole body to accomplish a task, and temporally, they move smoothly and continuously. We present AnthroVLA, a humanoid loco-manipulation system aimed at human-like WBI. Since a task constrains the body only through hand-object contact and foot placement, its high-level policy, System 1 (S1), predicts only the poses of the wrists and ankles and is pretrained on about 50,000 hours of egocentri

[Read more](https://arxiv.org/abs/2612.49157v1)

---

### Threat Protection Configuration for AI-Assisted Programming

AI coding assistants reduce programming effort, but over-reliance on them can bypass the attention, understanding, and judgment that programmers would otherwise exercise when writing code themselves. A programmer prompting an AI may reasonably want to finish the task at hand with little effort, even when longer-term goals, such as learning and software quality, call for more. Other stakeholders, such as instructors, mentors, and team leads, often share these goals but have little direct control over how the AI is used. We investigate how stakeholders can articulate their concerns as threat models and use them to configure AI coding assistants with protections for those longer-term goals. Thr

[Read more](https://arxiv.org/abs/2612.49152v1)

---

### Evaluating Compression Techniques for 3D Gaussian Splatting-based Immersive Scene Streaming over 5G/B5G Networks

Immersive 3D scene streaming over fifth-generation and beyond (5G/B5G) networks is expected to support demanding applications such as extended reality, holographic communication,and interactive volumetric visualization.Gaussian-based scene representations, including 3D Gaussian Splatting and its dynamic extensions, provide high visual quality and real-time rendering capabilities, but their deployment over mobile networks remains constrained by large data volumes, reconstruction complexity,and stringent delivery requirements.In this context, compression is essential not only to reduce storage and transmission overhead, but also to enable scalable immersive content delivery under bandwidth and

[Read more](https://arxiv.org/abs/2612.49141v1)

---

### Optimizing Differentially Private Inference for Heterogeneous Data Partitions

We study hypothesis testing and mean estimation from $N$ observations partitioned across $m$ centers that cannot pool records. Center $i$ privatizes a statistic of its $n_i$ observations under $\varepsilon_i$-differential privacy. For Gaussian mean testing, each center sums bounded transformations of individual observations and adds Laplace noise calibrated to the transformation's range. As the number of independent centers grows with fixed proportions of each $(n_i,\varepsilon_i)$ pair, we maximize local asymptotic power over the transformations and the weights in a weighted-sum test. The optimum clips observations at center-specific thresholds and weights the privatized statistics equally.

[Read more](https://arxiv.org/abs/2612.49124v1)

---

### Understanding Hidden-State Structure for Latent Communication in Multi-Agent LLMs

Latent communication methods for multi-agent LLMs often split hidden states into shared and private components, yet how agents' internal representations differ, how shared context reshapes them, and whether private-labeled features capture agent-specific information remain unclear. We study three same-model agents on GSM8K and MATH. After answering independently, each agent answers again after reading its own prior answer (own history), one shared answer, or all three answers. We compare their final-layer, last-token states by within-question dispersion and by the share of variance outside a shared linear subspace. First, relative to own history, reading all three answers brings states subst

[Read more](https://arxiv.org/abs/2612.49102v1)

---

### Generic Identification in Tree-Shaped Structural Causal Models: A Complete Graphical Criterion

In a linear structural causal model, every directed edge carries a direct causal effect, and confounding is modeled by correlated error terms (bidirected edges). An effect is generically identifiable if, for almost all parameter values, it can be recovered from the covariances of the observed variables. For models whose directed edges form a tree, recent randomized polynomial-time algorithms decide whether an effect generically has one, two, or infinitely many solutions, i.e., values consistent with these covariances. However, they rely on polynomial identity testing and do not explain why an effect has one solution and not two. We give the first complete graphical criterion for the number o

[Read more](https://arxiv.org/abs/2612.49087v1)

---

### Meta-Rubrics: Learning to Discover Rubrics at Deployment for Efficient Task Adaptation

Large language model (LLM) agents are increasingly deployed in open-ended environments where task objectives are under-specified and no task-specific evaluator is available. Reinforcement learning (RL) and inference-time search have driven major gains in verifiable domains such as math and coding, but these gains rely on a verification-generation (VG) gap: checking a solution is easier than producing one. In open-ended tasks, however, this gap cannot be assumed, because a verifier must first infer what constitutes success. This raises a central question: can an agent construct or widen such a gap at deployment time from a small amount of environment interaction and use this gap to aid policy

[Read more](https://arxiv.org/abs/2612.49083v1)

---


*This digest was automatically generated.*
