const express = require('express');
const mysql = require('mysql2');
const session = require('express-session');
const app = express();

// --- 1. AYARLAR VE STATİK KLASÖR ---
app.set('view engine', 'ejs');
// Formdan gelen verileri (POST isteklerini) okuyabilmek için gerekli ayar:
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public')); 

app.use(session({
    secret: 'giresun-proje-2026',
    resave: false,
    saveUninitialized: true
}));

// --- 2. VERİTABANI BAĞLANTISI (POOL YAPILANDIRMASI) ---
const db = mysql.createPool({
    host: '127.0.0.1', // IPv6 çakışmasını önlemek için IP kullanıldı
    port: 3306,        // XAMPP portu açıkça belirtildi
    user: 'root',
    password: '', 
    database: 'eticaret_ai',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// Bağlantının başarılı olup olmadığını test eden kontrol bloğu
db.getConnection((err, connection) => {
    if (err) {
        console.error('Veritabanı bağlantı hatası:', err.message);
    } else {
        console.log('Veritabanına başarıyla bağlanıldı!');
        connection.release();
    }
});

// --- 3. ROTALAR (ROUTES) ---

// ANA SAYFA
app.get('/', (req, res) => {
    db.query('SELECT * FROM products', (err, results) => {
        if (err) {
            console.error(err);
            return res.status(500).send("Veritabanı hatası");
        }
        res.render('index', { products: results });
    });
});

// --- EKLENEN KISIM: ÜRÜN EKLEME ROTALARI ---

// ÜRÜN EKLEME SAYFASINI GÖSTER (GET)
app.get('/urun-ekle', (req, res) => {
    res.render('add-product');
});

// FORMDAN GELEN ÜRÜNÜ VERİTABANINA KAYDET (POST)
app.post('/urun-ekle', (req, res) => {
    const { name, price, category, image_url } = req.body;
    
    const query = 'INSERT INTO products (name, price, category, image_url) VALUES (?, ?, ?, ?)';
    
    db.query(query, [name, price, category, image_url], (err, result) => {
        if (err) {
            console.error("Ürün eklenirken hata:", err);
            return res.status(500).send("Ürün eklenemedi.");
        }
        res.redirect('/');
    });
});
// ------------------------------------------

// SEPETE EKLEME
app.get('/sepete-ekle/:id', (req, res) => {
    const urunId = req.params.id;
    if (!req.session.sepet) { req.session.sepet = []; }

    db.query('SELECT * FROM products WHERE id = ?', [urunId], (err, result) => {
        if (err) {
            console.error(err);
            return res.status(500).send("Veritabanı hatası");
        }
        if (result.length > 0) {
            req.session.sepet.push(result[0]);
        }
        res.redirect('/sepet');
    });
});

// SEPETTEN ÜRÜN SİLME
app.get('/sepetten-sil/:index', (req, res) => {
    const index = req.params.index;
    if (req.session.sepet && req.session.sepet[index]) {
        req.session.sepet.splice(index, 1);
    }
    res.redirect('/sepet');
}); 

// SEPET SAYFASI
app.get('/sepet', (req, res) => {
    const sepet = req.session.sepet || [];
    let toplam = 0;
    sepet.forEach(item => { 
        toplam += parseFloat(item.price); 
    });
    res.render('cart', { sepet: sepet, toplam: toplam });
});

// --- 4. GELİŞMİŞ AI ASİSTAN ---
app.get('/ai-chat', (req, res) => {
    // msg parametresi yoksa hata oluşmaması için kontrol
    const userMsg = req.query.msg ? req.query.msg.toLowerCase() : "";
    let query = "SELECT * FROM products WHERE 1=1";
    let params = [];

    if (userMsg.includes("popüler") || userMsg.includes("en iyi") || userMsg.includes("beğenilen")) {
        query = "SELECT * FROM products ORDER BY favorite_count DESC LIMIT 3";
    } 
    else {
        if (userMsg.includes("telefon")) { query += " AND category = 'Telefon'"; }
        if (userMsg.includes("laptop") || userMsg.includes("bilgisayar")) { query += " AND category = 'Bilgisayar'"; }
        
        const fiyatMatch = userMsg.match(/(\d+)/);
        if (fiyatMatch && (userMsg.includes("altı") || userMsg.includes("ucuz"))) {
            query += " AND price <= ?";
            params.push(fiyatMatch[1]);
        }
    }

    db.query(query, params, (err, results) => {
        if (err) {
            console.error(err);
            return res.json({ reply: "Sorgu sırasında bir hata oluştu." });
        }
        let cevap = results.length > 0 ? "Senin için seçtiklerim:<br>" : "Maalesef uygun ürün bulamadım.";
        results.forEach(p => { 
            cevap += `⭐ <b>${p.name}</b> - ${p.price} TL <br>`; 
        });
        res.json({ reply: cevap });
    });
});

app.listen(3000, () => console.log('Sunucu http://localhost:3000 üzerinde aktif!'));