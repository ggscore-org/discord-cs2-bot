import "dotenv/config";
import { REST, Routes } from "discord.js";
import { resultsCommand } from "./commands.js";

const token = process.env.DISCORD_TOKEN;
const appId = process.env.DISCORD_APP_ID;
if (!token || !appId) {
  console.error("DISCORD_TOKEN and DISCORD_APP_ID required");
  process.exit(1);
}

const rest = new REST({ version: "10" }).setToken(token);
await rest.put(Routes.applicationCommands(appId), { body: [resultsCommand.toJSON()] });
console.log("Registered global /results");
