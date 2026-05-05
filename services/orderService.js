const pool = require("../db/connection");

exports.createOrder = async (items) => {
  const client = await pool.connect();

  try {
    // 🔹 Step 1: Extract product IDs
    const productIds = items.map(item => item.product_id);

    // 🔹 Step 2: Fetch products
    const { rows: products } = await client.query(
      "SELECT * FROM products WHERE id = ANY($1)",
      [productIds]
    );

    // 🔹 Step 3: Validate stock
    for (let item of items) {
      const product = products.find(p => p.id === item.product_id);

      if (!product) {
        throw new Error(`Product not found: ${item.product_id}`);
      }

      if (product.stock < item.quantity) {
        throw new Error(
          `Insufficient stock for ${product.name}. Available: ${product.stock}`
        );
      }
    }

    // 🔹 Step 4: Calculate total
    let total = 0;
    for (let item of items) {
      const product = products.find(p => p.id === item.product_id);
      total += parseFloat(product.price) * item.quantity;
    }

    // 🔥 Step 5: BEGIN transaction
    await client.query("BEGIN");

    // 🔹 Step 6: Create order
    const orderResult = await client.query(
      "INSERT INTO orders (total_amount) VALUES ($1) RETURNING *",
      [total]
    );

    const order = orderResult.rows[0];

    // 🔹 Step 7: Insert order items
    for (let item of items) {
      const product = products.find(p => p.id === item.product_id);

      await client.query(
        `INSERT INTO order_items (order_id, product_id, quantity, price_at_time)
         VALUES ($1, $2, $3, $4)`,
        [order.id, item.product_id, item.quantity, product.price]
      );

      // 🔹 Step 8: Update stock
      await client.query(
        "UPDATE products SET stock = stock - $1 WHERE id = $2",
        [item.quantity, item.product_id]
      );
    }

    // 🔥 Step 9: COMMIT
    await client.query("COMMIT");

    return order;

  } catch (err) {
    // 🔥 Step 10: ROLLBACK on error
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};