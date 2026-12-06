import { EmbedBuilder } from "discord.js";
import { Client, GatewayIntentBits, REST, Routes } from "discord.js";
import "dotenv/config";
import { resultsCommand } from "./commands.js";
import { fetchPlayedMatches, formatPlayedLines } from "./ggscore.js";

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error("DISCORD_TOKEN is required");
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once("ready", () => {
  console.log(`Logged in as ${client.user.tag}`);
});

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== "results") return;

  await interaction.deferReply();
  try {
    const { body, stale } = await fetchPlayedMatches(5);
    const embed = new EmbedBuilder()
      .setTitle(stale ? "Recent CS2 results (cached)" : "Recent CS2 results")
      .setDescription(formatPlayedLines(body).join("\n"))
      .setColor(0xf0b90b)
      .setFooter({ text: "Data: ggscore.net" })
      .setTimestamp();
    if (stale) {
      embed.addFields({
        name: "Temporary API outage",
        value: "Showing the last successful response while GGScore recovers.",
      });
    }
    await interaction.editReply({ embeds: [embed] });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await interaction.editReply({ content: `Could not fetch matches: ${message}` });
  }
});

async function registerCommands() {
  const appId = process.env.DISCORD_APP_ID || client.user?.id;
  if (!appId) {
    console.warn("Skip command register: set DISCORD_APP_ID or run npm run register");
    return;
  }
  const rest = new REST({ version: "10" }).setToken(token);
  await rest.put(Routes.applicationCommands(appId), {
    body: [resultsCommand.toJSON()],
  });
  console.log("Registered /results");
}

client.login(token).then(async () => {
  try {
    await registerCommands();
  } catch (error) {
    console.warn("Command registration failed:", error.message || error);
    console.warn("Run: DISCORD_APP_ID=... npm run register");
  }
});
