const express = require("express");
const cors = require("cors");
const { startCampaignWorker } = require("./src/worker/campaignWorker");
require("dotenv").config();

const campaignsRoutes = require("./src/routes/campaigns.routes");

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(campaignsRoutes);

app.get("/", (req, res) => res.send("API Campaigns funcionando"));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Servidor corriendo en puerto", PORT));
startCampaignWorker();