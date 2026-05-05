const express = require("express");
const pool = require("./db/connection");

const app = express();
app.use(express.json());

app.listen(3000, () => {
  console.log("🚀 Server running on port 3000");
});

const productRoutes = require("./routes/productRoutes");

app.use("/products", productRoutes);

const orderRoutes = require("./routes/orderRoutes");

app.use("/orders", orderRoutes);
app.use(express.static("public"));