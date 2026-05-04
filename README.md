# pi-mlflow-tracer

A Pi extension that adds MLflow tracing capabilities. It automatically logs agent runs, LLM provider requests, and tool executions to an MLflow tracking server.

## Installation

Ensure this directory is located in your Pi extensions folder (e.g. `~/.pi/extensions/pi-mlflow-tracer`). Pi will automatically discover and load the extension when starting.

You must install the extension's dependencies:

```bash
cd ~/.pi/extensions/pi-mlflow-tracer
npm install
```

## Configuration

The extension uses environment variables for configuration. If the required variables are not set, the extension will silently skip initialization (acting as a no-op).

### Required Environment Variables

You must set `MLFLOW_TRACKING_URI` and at least one of `MLFLOW_EXPERIMENT_NAME` or `MLFLOW_EXPERIMENT_ID`.

- `MLFLOW_TRACKING_URI`: The URL of your MLflow tracking server (e.g., `http://127.0.0.1:5000` or `https://your-mlflow-server.com`).
- `MLFLOW_EXPERIMENT_NAME`: The name of the MLflow experiment to log traces into. If the experiment does not exist, the extension will attempt to create it.
- `MLFLOW_EXPERIMENT_ID`: The numeric/string ID of the MLflow experiment.

### Optional Environment Variables

If your MLflow server is secured, you can provide authentication details using the following optional variables:

- `MLFLOW_TRACKING_USERNAME`
- `MLFLOW_TRACKING_PASSWORD`
- `MLFLOW_TRACKING_TOKEN`

## Usage

Simply run Pi with the required environment variables:

```bash
export MLFLOW_TRACKING_URI="http://127.0.0.1:5000"
export MLFLOW_EXPERIMENT_NAME="pi-agent-traces"

pi
```

Once activated, the extension hooks into Pi's event system and automatically reports traces to MLflow, providing full observability over:
- **Agent Runs**: Tracks the full chat loop and outputs.
- **LLM Calls**: Tracks raw provider requests and generation status.
- **Tool Executions**: Tracks specific tool calls (e.g. `bash`, `read`, `edit`), their inputs, outputs, and success status.
