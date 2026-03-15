require('dotenv').config();
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'skybook_secret_2026';
const DB_FILE = path.join(__dirname, 'skybook_db.json');

// ─── Simple JSON Database ─────────────────────────────────────────────────────
function readDB() {
    if (!fs.existsSync(DB_FILE)) {
        fs.writeFileSync(DB_FILE, JSON.stringify({ users: [], bookings: [] }, null, 2));
    }
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function writeDB(data) {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors({ origin: '*', credentials: true }));
app.use(express.json());
// Skip ngrok browser warning for all requests
app.use((req, res, next) => {
    res.setHeader('ngrok-skip-browser-warning', '1');
    next();
});
app.use(express.static(path.join(__dirname)));

// ─── ROOT ROUTE (FIX) ─────────────────────────────────────────────────────────
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'skybook_frontend.html'));
});

// ─── Auth Middleware ──────────────────────────────────────────────────────────
function authRequired(req, res, next) {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Authentication required' });
    }
    try {
        req.user = jwt.verify(header.slice(7), JWT_SECRET);
        next();
    } catch {
        return res.status(401).json({ error: 'Invalid or expired token. Please log in again.' });
    }
}

// ─── AUTH ROUTES ──────────────────────────────────────────────────────────────

// POST /api/signup
app.post('/api/signup', async (req, res) => {
    try {
        const { name, email, password } = req.body;
        if (!name || !email || !password)
            return res.status(400).json({ error: 'Name, email, and password are required' });
        if (!email.toLowerCase().endsWith('@gmail.com'))
            return res.status(400).json({ error: 'Only @gmail.com addresses are allowed' });
        if (password.length < 8)
            return res.status(400).json({ error: 'Password must be at least 8 characters' });

        const db = readDB();
        const existing = db.users.find(u => u.email.toLowerCase() === email.toLowerCase());
        if (existing)
            return res.status(409).json({ error: 'An account with this email already exists. Please log in.' });

        const password_hash = await bcrypt.hash(password, 12);
        const user = { id: Date.now(), name, email: email.toLowerCase(), password_hash, created_at: new Date().toISOString() };
        db.users.push(user);
        writeDB(db);

        const token = jwt.sign({ id: user.id, email: user.email, name }, JWT_SECRET, { expiresIn: '30d' });
        res.json({ success: true, token, user: { name, email: user.email } });
    } catch (err) {
        console.error('Signup error:', err);
        res.status(500).json({ error: 'Server error during signup' });
    }
});

// POST /api/login
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password)
            return res.status(400).json({ error: 'Email and password are required' });

        const db = readDB();
        const user = db.users.find(u => u.email.toLowerCase() === email.toLowerCase());
        if (!user)
            return res.status(401).json({ error: 'Invalid email or password' });

        const valid = await bcrypt.compare(password, user.password_hash);
        if (!valid)
            return res.status(401).json({ error: 'Invalid email or password' });

        const token = jwt.sign({ id: user.id, email: user.email, name: user.name }, JWT_SECRET, { expiresIn: '30d' });
        res.json({ success: true, token, user: { name: user.name, email: user.email } });
    } catch (err) {
        console.error('Login error:', err);
        res.status(500).json({ error: 'Server error during login' });
    }
});

// GET /api/me
app.get('/api/me', authRequired, (req, res) => {
    const db = readDB();
    const user = db.users.find(u => u.email === req.user.email);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user: { name: user.name, email: user.email, created_at: user.created_at } });
});

// POST /api/reset-password
app.post('/api/reset-password', async (req, res) => {
    try {
        const { email, newPassword } = req.body;
        if (!email || !newPassword)
            return res.status(400).json({ error: 'Email and new password required' });

        const db = readDB();
        const idx = db.users.findIndex(u => u.email.toLowerCase() === email.toLowerCase());
        if (idx === -1)
            return res.status(404).json({ error: 'No account found with this email' });
        if (newPassword.length < 8)
            return res.status(400).json({ error: 'Password must be at least 8 characters' });

        db.users[idx].password_hash = await bcrypt.hash(newPassword, 12);
        writeDB(db);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

// ─── BOOKING ROUTES ───────────────────────────────────────────────────────────

// GET /api/bookings
app.get('/api/bookings', authRequired, (req, res) => {
    const db = readDB();
    const bookings = db.bookings
        .filter(b => b.user_email === req.user.email)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    res.json({ bookings });
});

// POST /api/bookings/save
app.post('/api/bookings/save', authRequired, (req, res) => {
    try {
        const b = req.body;
        const db = readDB();
        const existing = db.bookings.find(bk => bk.booking_ref === b.booking_ref);
        if (existing) return res.json({ success: true, booking_ref: b.booking_ref });

        db.bookings.push({
            booking_ref: b.booking_ref,
            user_email: req.user.email,
            from_code: b.from || b.from_code,
            to_code: b.to || b.to_code,
            flight_number: b.flight || b.flight_number,
            airline_code: b.airline || b.airline_code,
            flight_date: b.date || b.flight_date,
            dep_time: b.depTime || b.dep_time,
            arr_time: b.arrTime || b.arr_time,
            duration: b.duration,
            aircraft: b.aircraft,
            class_type: b.class || b.class_type,
            seat: b.seat,
            pax_name: b.paxName || b.pax_name,
            price: b.price,
            total_price: b.total_price || b.price,
            payment_type: b.payment_type || 'real',
            payment_status: b.payment_status || 'confirmed',
            is_demo: b.is_demo ? 1 : 0,
            stripe_session_id: b.stripe_session_id || null,
            created_at: new Date().toISOString()
        });
        writeDB(db);
        res.json({ success: true, booking_ref: b.booking_ref });
    } catch (err) {
        console.error('Save booking error:', err);
        res.status(500).json({ error: 'Failed to save booking' });
    }
});

// ─── STRIPE PAYMENT ───────────────────────────────────────────────────────────
const stripeKey = process.env.STRIPE_SECRET_KEY;
const stripeEnabled = stripeKey && stripeKey !== 'sk_test_YOUR_STRIPE_SECRET_KEY_HERE';

app.get('/api/stripe-status', (req, res) => {
    res.json({ configured: stripeEnabled });
});

app.post('/api/create-checkout', authRequired, async (req, res) => {
    if (!stripeEnabled) {
        return res.status(503).json({ error: 'Stripe not configured. Add your STRIPE_SECRET_KEY to .env file. Use Demo Payment instead.' });
    }
    try {
        const stripe = require('stripe')(stripeKey);
        const { amount, currency, booking_ref, description } = req.body;

        const session = await stripe.checkout.sessions.create({
            payment_method_types: ['card'],
            line_items: [{
                price_data: {
                    currency: currency || 'usd',
                    product_data: { name: 'SkyBook Flight Ticket', description: description || 'Flight Booking ' + booking_ref },
                    unit_amount: Math.round(amount * 100),
                },
                quantity: 1,
            }],
            mode: 'payment',
            customer_email: req.user.email,
            metadata: { booking_ref, user_email: req.user.email },
            success_url: (process.env.FRONTEND_URL || 'http://localhost:' + PORT) + '/skybook_frontend.html?payment=success&session_id={CHECKOUT_SESSION_ID}&ref=' + booking_ref,
            cancel_url: (process.env.FRONTEND_URL || 'http://localhost:' + PORT) + '/skybook_frontend.html?payment=cancelled',
        });

        res.json({ success: true, checkout_url: session.url, session_id: session.id });
    } catch (err) {
        console.error('Stripe error:', err.message);
        res.status(500).json({ error: 'Payment error: ' + err.message });
    }
});

app.post('/api/verify-payment', authRequired, async (req, res) => {
    if (!stripeEnabled) return res.status(503).json({ error: 'Stripe not configured' });
    try {
        const stripe = require('stripe')(stripeKey);
        const { session_id } = req.body;
        const session = await stripe.checkout.sessions.retrieve(session_id);
        if (session.payment_status === 'paid') {
            const db = readDB();
            const booking = db.bookings.find(b => b.booking_ref === session.metadata.booking_ref);
            if (booking) {
                booking.payment_status = 'paid';
                booking.stripe_session_id = session_id;
                writeDB(db);
            }
            res.json({ success: true, paid: true, booking_ref: session.metadata.booking_ref });
        } else {
            res.json({ success: true, paid: false });
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ─── START SERVER ─────────────────────────────────────────────────────────────
app.listen(PORT, () => {
    console.log('\n🚀 SkyBook Server running at http://localhost:' + PORT);
    console.log('📁 Open: http://localhost:' + PORT + '/skybook_frontend.html');
    console.log('🔑 Stripe: ' + (stripeEnabled ? 'CONFIGURED ✅' : 'NOT configured — use Demo Payment'));
    console.log('💾 Database: skybook_db.json\n');
});
