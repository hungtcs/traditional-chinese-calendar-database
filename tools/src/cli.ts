#!/usr/bin/env node
import { defineCommand, runMain } from "citty";
import { parseCommand } from "./commands/parse.js";
import { encodeCommand } from "./commands/encode.js";
import { verifyCommand } from "./commands/verify.js";
import { vectorsCommand } from "./commands/vectors.js";

const main = defineCommand({
  meta: {
    name: "tccd",
    version: "0.0.1",
    description:
      "Traditional Chinese Calendar Database CLI (parse, encode, verify, vectors)",
  },
  subCommands: {
    parse: parseCommand,
    encode: encodeCommand,
    verify: verifyCommand,
    vectors: vectorsCommand,
  },
});

void runMain(main);
