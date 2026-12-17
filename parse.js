const fs = require('fs');

const file = process.argv[2];
if (!file) {
    console.error('Укажите файл: node parse.js <файл.txt>');
    process.exit(1);
}
if (!fs.existsSync(file)) {
    console.error('Файл не найден:', file);
    process.exit(1);
}

const buf = fs.readFileSync(file);

// Определяем кодировку: UTF-16LE / UTF-16BE / UTF-8
let raw;
if (buf[0] === 0xFF && buf[1] === 0xFE) {
    raw = buf.slice(2).toString('utf16le');
} else if (buf[0] === 0xFE && buf[1] === 0xFF) {
    const sw = Buffer.from(buf.slice(2));
    sw.swap16();
    raw = sw.toString('utf16le');
} else {
    // Проверка на UTF-16LE без BOM (очень частый случай)
    let zeros = 0;
    for (let i = 1; i < Math.min(buf.length, 2000); i += 2) {
        if (buf[i] === 0) zeros++;
    }
    if (zeros > 100) {
        raw = buf.toString('utf16le');
    } else {
        const utf8 = buf.toString('utf8');
        raw = utf8.includes('\uFFFD') ? buf.toString('win1251') : utf8;
    }
}
raw = raw.replace(/^\uFEFF/, '');

// Дальше — ваш существующий код разбора
const lines = raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
// ... и так далее ...

// --- 2. Разбиваем текст на блоки по номерам вопросов ---
// Ищем начало каждого вопроса: цифра(ы) + точка/скобка + пробел
// Сначала нормализуем переносы
raw = raw.replace(/\r\n?/g, '\n');

// Разрезаем по позициям, где строка начинается с "число. "
const parts = raw.split(/\n(?=\s*\d+\s*[.)]\s+)/);

const blocks = [];

for (const part of parts) {
    const lines = part.split('\n').map(s => s.trim()).filter(Boolean);
    if (!lines.length) continue;

    // Первая строка — вопрос (с номером или без)
    let q = lines[0].replace(/^\d+\s*[.)]\s*/, '').trim();
    if (!q || /^Тестовый контроль/i.test(q)) continue;

    const o = [];
    let c = 0;

    for (let i = 1; i < lines.length; i++) {
        let line = lines[i];
        // Вариант начинается с +, -, * (возможно с точками/пробелами)
        if (/^[+\-*]/.test(line)) {
            const isCorrect = line.startsWith('+');
            const val = line.replace(/^[+\-*]\s*[.\s]*/, '').trim();
            if (!val) continue;
            o.push(val);
            if (isCorrect) c = o.length - 1;
        } else {
            // Продолжение предыдущего варианта или формулировки
            if (o.length > 0) {
                o[o.length - 1] += ' ' + line;
            } else {
                q += ' ' + line;
            }
        }
    }

    if (o.length >= 2) blocks.push({ q, o, c });
}

console.error('Готово. Вопросов:', blocks.length);
console.error('Распределение по числу вариантов:',
    blocks.reduce((acc, b) => { acc[b.o.length] = (acc[b.o.length] || 0) + 1; return acc; }, {}));

fs.writeFileSync('questions.js', 'window.QUESTIONS_BANK = ' + JSON.stringify(blocks, null, 2) + ';\n', 'utf8');
console.error('Файл questions.js записан в UTF-8');