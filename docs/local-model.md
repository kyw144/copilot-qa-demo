# Running on your own model

A model you host yourself costs no Copilot credits, so it suits long runs, many repeats and work that must stay on your own network. It does not stand in for Copilot's own models: the two gave different results here, and a run on Copilot's Auto model turned out to cost little. Both are measured in [Back to Copilot's own models in the CLI](#back-to-copilots-own-models-in-the-cli).

The Copilot CLI route below was used with a self-hosted DeepSeek model behind an OpenAI-compatible endpoint, at about 30 tokens per second. The VS Code route follows VS Code's documentation and wasn't run here.

## What the model needs

- **An OpenAI-compatible API**, meaning `/v1/chat/completions` and `/v1/models`. llama.cpp's `llama-server`, Ollama, LM Studio, vLLM and MLX servers all provide one.
- **Tool calling and streaming.** Without tool calling, Copilot can't read the ticket, call the MCP servers or write files.
- **A big enough context window.** Copilot's own prompt (instructions, tool definitions, the skill list) is large before the conversation even starts.
- **A private address**, for example localhost or a Tailscale name. Keep it out of the repository: everything below goes into files in your home folder.

## Copilot CLI

Create `~/.copilot/providers.json` (on Windows, `%USERPROFILE%\.copilot\providers.json`). Copilot also writes this file when you add a model through `/model`.

```json
{
  "providers": [
    { "name": "my-model-host", "type": "openai", "baseUrl": "http://<host>:<port>/v1" }
  ],
  "models": [
    {
      "id": "<model id>",
      "provider": "my-model-host",
      "name": "My model",
      "maxPromptTokens": 128000,
      "maxOutputTokens": 32000,
      "capabilities": { "supports": { "toolCalls": true, "streaming": true } }
    }
  ]
}
```

- `id` must be the model id the server reports at `GET /v1/models`.
- Set `maxPromptTokens` to what the server really supports. The CLI otherwise assumes 128,000, and a larger number doesn't make the model's context any bigger.
- Set `maxOutputTokens` as high as the server allows if the model reasons before it answers: the reasoning counts against it. With 32,000, one review reasoned for 16 minutes and ran out (finish reason `length` in the session's `events.jsonl`). The CLI carried on in a second message, so the answer arrived in two parts, and a later review used almost 29,000. `npm run flow` notices a review whose count line is missing or whose table is short and asks once more, but a higher limit avoids the second run.
- If the server needs a key, add `apiKey` to the provider, or `apiKeyCommand` to read it from somewhere safer. The file isn't in the repository, but it is still plain text.

Then pick the model:

- **For one run:** `copilot --model my-model-host/<model id> …`
- **Inside a session:** `/model`
- **As the default:** `/model --global`

To try a model without the file, set `COPILOT_PROVIDER_BASE_URL` and `COPILOT_MODEL` for that one run instead. See `copilot help providers-local`.

To run the headless pipeline on your model, add `--model`. It runs the design, the review and, when the review has blocking findings, one fix round and a second review:

```powershell
npm run flow -- SCRUM-12 --model my-model-host/<model id>
```

## VS Code

1. Turn on the experimental setting `chat.agentHost.byokModels.enabled`, so that Copilot harness sessions can use your own models.
2. Run **Chat: Manage Language Models**, then choose **Add Models** → **Custom Endpoint**.
3. Enter a group name and a display name. If the server doesn't check the key, enter any placeholder. Choose the **Chat Completions** API type.
4. In the `chatLanguageModels.json` file that opens, choose one of two ways to set up the model:
   - set `url` to `http://<host>:<port>/v1` to discover the models automatically;
   - or list the model yourself with `toolCalling: true`, `maxInputTokens` and `maxOutputTokens`.
5. Pick the model in the chat's model picker. A model without tool calling isn't offered to agents.

## Things to know

- **A single prompt cache makes parallel sessions slow.** Many local servers keep the prompt cache of one session at a time, and every switch between sessions makes it re-read the whole prompt. `npm run flow` runs its sessions one after another for that reason too. Use one client at a time.
- **Automatic model selection isn't available** with your own model. Features that run on GitHub's servers, such as the cloud agent and code review, still use GitHub's models.
- **GitHub doesn't count these runs** against your Copilot allowance. The CLI reports their tokens (`npm run flow` writes a usage file per step next to its transcript), but no credits.

## Back to Copilot's own models in the CLI

Checked with the Copilot CLI 1.0.119 and a Copilot Free account.

- **Sign-in.** Your own model works without a GitHub login, so the CLI may never have asked for one. With the GitHub CLI (`gh`) signed in, the Copilot CLI used that login by itself: a session started with no token in the environment ran and was charged to the account. Without `gh`, `copilot login` is the documented way.
- **The model is Auto's choice here, and nothing changed it.** Auto chose `mai-code-2-flash` in every session. `--model mai-code-2-flash` was refused: "Model "mai-code-2-flash" is not available." `COPILOT_AUTO_TIER=intelligence` (`copilot help environment`) got the same model. `--reasoning-effort high` was refused: "Model "auto" does not support reasoning effort configuration". So on this plan, in the CLI, a run can't pick a stronger model or make this one think longer, and the usage file is where you read which model answered.
- **The providers file gets in the way of `auto`.** With `~/.copilot/providers.json` in place, `copilot --model auto …` ended after a few seconds with "Error: No supported model available", and the CLI's log said "Custom provider requires an explicit model". Nothing was spent. For a run on Copilot's models, point the CLI at a file without providers, for that terminal only:

  ```powershell
  [IO.File]::WriteAllText("$env:TEMP\no-providers.json", '{ "providers": [], "models": [] }')
  ```

  ```powershell
  $env:COPILOT_PROVIDERS_CONFIG = "$env:TEMP\no-providers.json"
  ```

- **Cap what a step may spend.** `npm run flow -- SCRUM-12 --model auto --max-ai-credits 30` passes the CLI's own cap to every step. 30 is the smallest the CLI accepts.

What one run cost there, with `--model auto` choosing `mai-code-2-flash`:

| Run | Time | AI credits |
|---|---|---|
| The pipeline on SCRUM-12 (design and review, no fix round) | 4 min 52 s | 2.1 (design 1.65, review 0.46) |
| The pipeline on the SCRUM-17 follow-up, with a fix round and a second review (four sessions) | 5 min 25 s | 2.9 (design 1.38, review 0.47, fix 0.60, review 0.45) |
| One review of a finished design | 1 min 12 s | 0.78 |

Eleven more pipeline runs on SCRUM-12 cost between 1.8 and 5.0 credits each, the dearest with a fix round. The account's own quota read 200 AI credits a month before the first run and 196.9 after the first two. The same pipeline took between 57 minutes and 2 hours on the self-hosted model.

**The result is not the same on the two models**, so a run on your own model doesn't show what Copilot's would give you:

- The designs on Auto's model are thinner. Three runs on the same texts gave 25, 28 and 32 steps and 3 open questions for SCRUM-12, where the self-hosted model wrote 33 to 46 steps and 9 to 14 questions. One of the three opened a technique reference file, and none found the legacy case SHOPQA-6.
- Its review found the wrong totals in two designs whose own reviews on the self-hosted model had passed them, and few of those reviews' smaller findings. It is short and not the same twice: five reviews of one follow-up design counted 4, 0, 1, 0 and 1 findings, and four of them missed a check that an update takes out of the TMS.
- It edits files with `apply_patch`, where the self-hosted model used `create` and `edit`. The guard hook reads both. If you write a hook of your own, test it with each kind, because the tool depends on the model.

Thirteen pipeline runs on Auto's model and five on the self-hosted one, on two tickets, so this is what happened here and not a rule. All were in the CLI: VS Code's Auto may pick another model for the same account, and a stronger model costs more per token. Try your prompts on the model your team will use.
