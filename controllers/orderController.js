const pool = require("../db/connection");
const orderService = require("../services/orderService");

// CREATE ORDER (we’ll add logic next)
exports.createOrder = async (req, res) => {
  try {
    const { items } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({ error: "Order must have items" });
    }

    const order = await orderService.createOrder(items);

    res.status(201).json(order);

  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

// GET all orders
exports.getAllOrders = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT 
        o.id as order_id,
        o.total_amount,
        o.created_at,
        oi.quantity,
        oi.price_at_time,
        p.name as product_name
      FROM orders o
      JOIN order_items oi ON o.id = oi.order_id
      JOIN products p ON oi.product_id = p.id
      ORDER BY o.created_at DESC`
    );

    const ordersMap = {};

    result.rows.forEach(row => {
      if (!ordersMap[row.order_id]) {
        ordersMap[row.order_id] = {
          id: row.order_id,
          total_amount: parseFloat(row.total_amount),
          created_at: row.created_at,
          items: []
        };
      }

      ordersMap[row.order_id].items.push({
        product_name: row.product_name,
        quantity: row.quantity,
        price: parseFloat(row.price_at_time)
      });
    });

    const orders = Object.values(ordersMap);

    res.json(orders);

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// GET order by ID
exports.getOrderById = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT 
        o.id as order_id,
        o.total_amount,
        o.created_at,
        oi.quantity,
        oi.price_at_time,
        p.name as product_name
      FROM orders o
      JOIN order_items oi ON o.id = oi.order_id
      JOIN products p ON oi.product_id = p.id
      WHERE o.id = $1`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Order not found" });
    }

    const order = {
      id: result.rows[0].order_id,
      total_amount: parseFloat(result.rows[0].total_amount),
      created_at: result.rows[0].created_at,
      items: result.rows.map(row => ({
        product_name: row.product_name,
        quantity: row.quantity,
        price: parseFloat(row.price_at_time)
      }))
    };

    res.json(order);

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};