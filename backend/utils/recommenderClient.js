//Axios client specifically for communicating with the recommender service.
const axios = require("axios");

const client = axios.create({
  baseURL: process.env.RECOMMENDER_SERVICE_URL || "http://localhost:5001",
  timeout: 8000,
  headers: process.env.RECOMMENDER_SERVICE_TOKEN //This checks whether you have configured a service token.
    ? { "X-Service-Token": process.env.RECOMMENDER_SERVICE_TOKEN }
    : {},
});

module.exports = client;
