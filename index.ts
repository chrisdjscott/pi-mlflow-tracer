import * as mlflow from "mlflow-tracing";
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";

let currentAgentSpan: mlflow.LiveSpan | undefined;
let llmSpan: mlflow.LiveSpan | undefined;
let toolSpans = new Map<string, mlflow.LiveSpan>();

export default async function (pi: ExtensionAPI) {
  if (!process.env.MLFLOW_TRACKING_URI || (!process.env.MLFLOW_EXPERIMENT_ID && !process.env.MLFLOW_EXPERIMENT_NAME)) {
    return;
  }

  let trackingUri = process.env.MLFLOW_TRACKING_URI;
  let experimentId = process.env.MLFLOW_EXPERIMENT_ID;

  if (!experimentId && process.env.MLFLOW_EXPERIMENT_NAME) {
    const experimentName = process.env.MLFLOW_EXPERIMENT_NAME;
    try {
      const headers: Record<string, string> = {};
      if (process.env.MLFLOW_TRACKING_USERNAME && process.env.MLFLOW_TRACKING_PASSWORD) {
        const auth = Buffer.from(`${process.env.MLFLOW_TRACKING_USERNAME}:${process.env.MLFLOW_TRACKING_PASSWORD}`).toString('base64');
        headers["Authorization"] = `Basic ${auth}`;
      } else if (process.env.MLFLOW_TRACKING_TOKEN) {
        headers["Authorization"] = `Bearer ${process.env.MLFLOW_TRACKING_TOKEN}`;
      }

      // 1. Try to get the experiment by name
      let res = await fetch(`${trackingUri}/api/2.0/mlflow/experiments/get-by-name?experiment_name=${encodeURIComponent(experimentName)}`, { headers });
      if (res.ok) {
        const data = await res.json() as any;
        if (data.experiment && data.experiment.experiment_id) {
          experimentId = data.experiment.experiment_id;
        }
      }

      // 2. If it doesn't exist, create it
      if (!experimentId) {
        res = await fetch(`${trackingUri}/api/2.0/mlflow/experiments/create`, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ name: experimentName }),
        });
        if (res.ok) {
          const data = await res.json() as any;
          experimentId = data.experiment_id;
        } else {
          console.error(`Failed to create experiment ${experimentName}: ${res.statusText}`);
        }
      }
    } catch (e) {
      console.error(`Error resolving MLFLOW_EXPERIMENT_NAME: ${e}`);
    }
  }

  // Fallback to "0" if we still don't have an ID
  if (!experimentId) {
    experimentId = "0";
  }

  mlflow.init({
    trackingUri,
    experimentId,
    trackingServerUsername: process.env.MLFLOW_TRACKING_USERNAME,
    trackingServerPassword: process.env.MLFLOW_TRACKING_PASSWORD,
    trackingServerToken: process.env.MLFLOW_TRACKING_TOKEN,
  });

  pi.on("agent_start", (event: any) => {
    currentAgentSpan = mlflow.startSpan({
      name: "pi_agent_run",
      spanType: mlflow.SpanType.AGENT,
    });
  });

  pi.on("agent_end", async (event: any) => {
    if (currentAgentSpan) {
      currentAgentSpan.end({
        outputs: event.messages,
      });
      currentAgentSpan = undefined;
    }
    await mlflow.flushTraces();
  });

  pi.on("before_provider_request", (event: any) => {
    llmSpan = mlflow.startSpan({
      name: "llm_call",
      spanType: mlflow.SpanType.LLM,
      parent: currentAgentSpan,
      inputs: event.payload,
    });
  });

  pi.on("after_provider_response", (event: any) => {
    if (llmSpan) {
      llmSpan.end({
        status: event.status === 200 ? mlflow.SpanStatusCode.OK : mlflow.SpanStatusCode.ERROR,
      });
      llmSpan = undefined;
    }
  });

  pi.on("tool_execution_start", (event: any) => {
    const span = mlflow.startSpan({
      name: `tool_${event.toolName}`,
      spanType: mlflow.SpanType.TOOL,
      parent: currentAgentSpan,
      inputs: event.args,
    });
    toolSpans.set(event.toolCallId, span);
  });

  pi.on("tool_execution_end", (event: any) => {
    const span = toolSpans.get(event.toolCallId);
    if (span) {
      span.end({
        outputs: event.result,
        status: event.isError ? mlflow.SpanStatusCode.ERROR : mlflow.SpanStatusCode.OK,
      });
      toolSpans.delete(event.toolCallId);
    }
  });
}
