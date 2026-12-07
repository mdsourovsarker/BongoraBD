"use strict";

const childProcess = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const projectPython = path.resolve(
  __dirname,
  "..",
  ".venv",
  process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
);
const defaultPython =
  process.env.BONGORA_PYTHON ||
  (fs.existsSync(projectPython)
    ? projectPython
    : process.platform === "win32"
      ? "python"
      : "python3");

exports.spawn = (command, args, options) =>
  childProcess.spawn(
    command === "python3" ? defaultPython : command,
    args,
    options,
  );
