const pg = require('pg');
const { Pool } = pg;

const pool = new Pool({
  user: 'postgres',
  host: 'localhost',
  database: 'flash_sale',
  password: 'mysecretpassword',
  port: '5432',
  max: 20,
});

async function setupDatabase() {
  const client = await pool.connect();
  try {
    await client.query('DROP TABLE IF EXISTS products CASCADE');
    await client.query('DROP TABLE IF EXISTS purchases CASCADE');

    await client.query(`
        CREATE TABLE products (
          id SERIAL PRIMARY KEY,
          name VARCHAR(255),
          stock_count INTEGER NOT NULL CHECK (stock_count >= 0)
        )
      `);

    await client.query(`
        CREATE TABLE purchases (
          id SERIAL PRIMARY KEY,
          product_id INTEGER REFERENCES products(id),
          user_id INTEGER NOT NULL,
          created_at TIMESTAMP DEFAULT Now()
        )
      `);

    await client.query(`
      INSERT INTO products (name, stock_count) VALUES ('flash Sale Item', 10);
      `);

    console.log('Database setup complete');
  } catch (err) {
    client.release();
  }
}

async function purchaseItem(userId) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const result = await client.query(
      'SELECT stock_count FROM products WHERE id=1 FOR UPDATE'
    );

    const currentStock = result.rows[0].stock_count;

    if (currentStock <= 0) {
      await client.query('ROLLBACK');
      return { success: false, reason: 'Out of stock' };
    }

    await client.query(
      'UPDATE products SET stock_count = stock_count -1 WHERE id = 1'
    );

    await client.query(
      'INSERT INTO purchases(product_id, user_id) VALUES(1, $1)',
      [userId]
    );

    await client.query('COMMIT');
    return {
      success: true,
      userId,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    return { success: false, reason: error.message };
  } finally {
    client.release();
  }
}

async function runSimulation() {
  console.log('\n🚀 Starting flash sale simulation...\n');

  const promises = [];
  for (let userId = 1; userId <= 20; userId++) {
    promises.push(purchaseItem(userId));
  }
  const results = await Promise.all(promises);

  const successful = results.filter((r) => r.success);
  const failed = results.filter((r) => !r.success);

  const client = await pool.connect();
  try {
    const result = await client.query(
      'SELECT stock_count FROM products WHERE id=1'
    );

    const finalStock = result.rows[0].stock_count;

    console.log(`\n📦 Final stock count: ${finalStock}`);

    if (finalStock === 0 && successful.length === 10 && failed.length === 10) {
      console.log('\n✅ SUCCESS: Data integrity maintained!');
    } else {
      console.log('\n❌ FAILURE: Data integrity violated!');
    }
  } finally {
    client.release();
  }
}

async function main() {
  try {
    await setupDatabase();
    await runSimulation();
  } catch (error) {
    console.error('Error:', error);
  } finally {
    await pool.end();
  }
}

main();
