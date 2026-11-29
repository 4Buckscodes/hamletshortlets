# Virlo Playbook for Hamlet Short Lets

Captured instructions for using Virlo (short-form video intelligence for TikTok, Instagram Reels and YouTube Shorts) with Claude. Keep this file so the workflows survive after the Virlo connection is removed or re-added.

Note: the prompts below only return real data while the Virlo connector is attached. Without it, Claude can only follow the writing and interview steps. It must never invent video data.

## 1. Connect / disconnect

- Connect (Claude app): virlo.ai/claude -> Connect Claude -> create account -> Open Virlo in Claude -> Connect. In each new chat, switch it on from the + menu under Connectors.
- Connect (Claude Code):
  ```bash
  claude mcp add --transport http virlo https://dev.virlo.ai/api/mcp/mcp
  ```
  then run `/mcp` and sign in.
- Disconnect: remove the connector in Claude settings -> Connectors (app), or run `claude mcp remove virlo` (Claude Code). Billing and plans: app.virlo.ai/billing or dev.virlo.ai/dashboard/billing.

## 2. What Virlo does

A searchable library of analysed viral videos. Each video comes back already "watched": format (faceless, talking head, slideshow, POV), spoken hook, on-screen text, script, who is on camera, trend stage, sound, brands, comments and country. Videos are ranked by Virality Score, not raw views.

Virality Score guide: 35+ exceptional, 25-35 very strong, 18-25 strong, 10-18 promising. Never compare raw views across platforms.

## 3. Tools and rough costs

| Need | Tool | Cost |
|---|---|---|
| Ask using my saved niche or agent data | ask_virlo | data read cost |
| Example videos by topic, look, size, dates | find_videos | $0.05 per 25 |
| Find creators by topic, bio, follower range | find_creators | $0.05 per 25 |
| Fresh data on demand or a niche kept updated | create_research_agent | $0.50/run, $1.50 with Data Intelligence |
| Read agent results | get_agent_report, then get_agent_data | free for own agents |
| Why one video popped | analyze_video | varies |
| Vet a creator | lookup_creator | varies |
| Hooks, formats, sounds, topics | search_hooks, get_content_trends, get_trending_sounds, get_topic_trends | varies |
| Write hooks or scripts from real videos | find_videos with for_writing true, then show_hooks / show_script | varies |
| Follow a creator or video over time | track_creator, track_video, get_tracking_data | varies |
| Live facts | raw_creator, raw_creator_videos, raw_video, raw_comments, raw_transcript, raw_search | varies |
| Meta ads | raw_advertiser_search, raw_advertiser_ads, raw_ad_search, raw_ad | varies |
| Places | find_places, lookup_place | $0.05 |

Rules: put every filter in one call (each call costs). Never page again just to re-sort. Ask before starting any research agent, and say the price first. Lead answers with the 3-5 best findings, real numbers, handles and links, then one next step.

## 4. Setup interview (run once)

Paste this to Claude:

```
Interview me so you can build my social media brain.

Ask me ONE question per message and wait for my answer before the next. Cover:
1. What I sell, who I sell to, and what I'm pushing this month
2. Who buys: what they'd type into TikTok or Instagram search, and the 5-10 brands and creators they already follow
3. My 3-5 biggest competitors (handles if I know them)
4. How I sound: ask me to paste 10 things I've written, then ask which words I'd never use
5. My offer: the one thing I want a viewer to do after watching
6. My platforms and my handles

Keep going until you're 95% sure your writing would pass as mine.
Then save four files: me/about.md, me/audience.md, me/voice.md, me/offer.md.
Then, using Virlo, run build_virlo_skill with everything you learned.
Use my words, not yours. If I didn't say it, leave it out.
```

Rule: if the user did not say it, it does not go in the files.

Hamlet-specific note: the target audience is GUESTS (people booking a short-let), not hosts or investors. Searches must be worded for travellers, for example apartment tours, where I stayed, Airbnb vs hotel, short let in [city]. Host and investor content dominates the library and will mislead if not filtered out.

## 5. The five weekly workflows

### Workflow 1: Find outliers
```
Using Virlo, show me the outlier videos in my niche from the last 30 days.
Only outliers from creators under 100K followers.
TikTok, Instagram and YouTube Shorts. Rank by how big an outlier each one is, never by raw views.
Leave out paid posts and AI-made videos.
For each: link, first line spoken, on-screen text, how it was shot, one sentence on why it fits MY guests.
Then give the one pattern that shows up in 3 or more of them.
```
Variants: "only videos I could film alone on my phone this week (faceless, hands only, or me talking to camera, real footage only)" and "find small creators under 50K followers with at least 3 outliers in the last 60 days, as a table."

### Workflow 2: Tear apart a competitor
```
Using Virlo, pull @[competitor]'s last 30 videos.
Rank them against their own average views.
Tell me the 3 biggest outliers and, for each: first line, format, length, and what is different from their flops.
```
Then:
```
Get the full transcripts of those 3 videos and the top 100 comments on each.
Bold the first line of each transcript.
Group comments into questions, loves, complaints. Quote exactly.
Give 5 video ideas, each built on a real comment.
```
Ads: find the competitor's Meta ads, sort by how long they have run (long-running means it is paying), then find organic videos that look like their top 3 ads.

### Workflow 3: Hooks, formats, sounds
```
Using Virlo, what hooks are winning in my niche in the last 14 days?
Top 10 as a table: exact opening line, what is on screen in the first second, hook type, views, link.
Then tell me which hook TYPE is winning most.
```
```
Which formats are creators copying right now that [what I sell] could film this week?
For each: what stays the same, what I swap in, whether it is new / rising / peaking, and 3 examples.
Only formats still rising.
```
```
Any sounds breaking out in my niche this week that most accounts have not used yet?
```
Rising is the only stage worth filming. Peaking means late.

### Workflow 4: Overnight agent
```
Using Virlo, set up an agent that watches my niche every day.
Goal: find the videos my guests cannot stop watching (from my Virlo skill).
Search my competitors by name, the problems my guests have, and people searching for [what I sell].
Turn on hook and format analysis, and keep autopilot on.
```
Weekly check:
```
Using Virlo, what did my agent find this week?
Top 8 videos, what is working (formats, hook styles, who is on camera), any creator breaking out, and any search words autopilot changed and why.
```
Always get the price and a yes before the agent is created.

### Workflow 5: Make videos in my voice
```
Using Virlo, from everything you found this week, give me 5 hooks for [what I am pushing this month].
Keep each winning hook's structure and swap in my story.
Show each hook with the real source video, its views, and why it works.
Use my voice from me/voice.md and none of my never-use words.
```
```
Write a 20-30 second script for hook #2 in my voice.
Give me what I say, the on-screen text and the shot, beat by beat, plus a caption.
Cite the video it came from. Then type "next" until I have a week.
```
Friday review:
```
Using Virlo, track my account (handle in me/about.md). For each video I posted this week, write to memory/findings.md: what it was based on, how it did against my normal, and one thing to change.
When the same lesson shows up 3 times, suggest it as a rule. I decide.
```

## 6. Weekly rhythm

1. Monday: what did my agent find this week (Workflow 4)
2. Monday: winning hooks and rising formats (Workflow 3)
3. Midweek: teardown of whoever just popped (Workflow 2)
4. Before filming: 5 hooks, then scripts (Workflow 5)
5. Friday: findings check (Workflow 5)

## 7. One-shot setup prompt

```
Build my social media second brain with Virlo, one step at a time. Show me each result before moving on.

1. Interview me ONE question per message (what I sell, my guests, what they search, my competitors, 10 things I've written, words I never use, my offer, my handles) until you're 95% sure you can write like me. Save me/about.md, me/audience.md, me/voice.md, me/offer.md, then run build_virlo_skill.
2. Show me this month's outlier videos in my niche, ranked by how big an outlier each one is, with the first line and why each fits my guests.
3. Tear down my top competitor's last 30 videos against their own average, with the transcripts and comments of their top 3.
4. Give me the winning hooks and the rising formats in my niche.
5. Set up a daily agent on my niche with autopilot on.
6. Write 5 hooks and one script in my voice, each citing its source video.
If I didn't tell you something, ask. Never make it up.
```

## 8. Findings from the test runs (November 2026, TikTok-heavy library)

Host-side search (short let / Airbnb host / short term rental, since Nov 1): 59 matches. Winners were host and investor stories. Top outlier: @bethlaural, checkout surprise in a basement Airbnb, 2.1M views, score 42.8. Hook types led by story tease (12), bold claim (9), tutorial promise (9). Talking head was the top format (25).

Guest-side search (outliers, under 100K followers, since Oct 30): 22 matches, mostly apartment tours and renters, little genuine guest content in the library.
- Very short silent tours win. Examples: @emily_signo, 7 seconds, 2.4M views, score 54; @mack.moulton, 9 seconds, 2.2M views, score 44.7.
- POV text hooks are the most common (4 of 22), for example "pov: your sign to move".
- Morning or natural light, no talking, B-roll or handheld only (no talking heads in the set).
- A pet or personal touch helps (@simplysavannarose, score 33.1).
- On-screen price or distance helps ("19 min from downtown", "$847 per roommate").

Ideas for Hamlet from this: a 7-10 second 7am silent tour with a POV line; a "[X] minutes from [landmark]" overlay; a flipped checkout-surprise video ("what guests find" or "how we prep the flat").

Open gaps: the city and market for Hamlet were not provided, so regional searches have not been run. A fresh research agent on guest-intent content ("where I stayed", "Airbnb vs hotel", "short let in [city]") was priced at $0.50 once ($1.50 with Data Intelligence) but not started.
