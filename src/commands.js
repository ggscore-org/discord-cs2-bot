import { SlashCommandBuilder } from "discord.js";

export const resultsCommand = new SlashCommandBuilder()
  .setName("results")
  .setDescription("Recent CS2 match results (GGScore API)");
