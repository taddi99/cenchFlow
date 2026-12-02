import { parseAmountToMinorUnits, SUPPORTED_CURRENCIES } from './money';

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let value = '';
  let insideQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"') {
      if (insideQuotes && text[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (character === ',' && !insideQuotes) {
      row.push(value);
      value = '';
    } else if ((character === '\n' || character === '\r') && !insideQuotes) {
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      row.push(value);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      value = '';
    } else {
      value += character;
    }
  }

  if (insideQuotes) throw new Error('The CSV file contains an unclosed quoted field.');
  row.push(value);
  if (row.some((cell) => cell.trim())) rows.push(row);
  return rows;
}

export function parseTransactionsCsv(text) {
  const rows = parseCsvRows(text.replace(/^\uFEFF/, ''));
  if (rows.length < 2) throw new Error('The CSV file must contain a header and at least one transaction.');

  const headers = rows[0].map((header) => header.trim().toLowerCase());
  const requiredHeaders = ['description', 'type', 'category', 'date', 'amount', 'currency'];
  const missingHeaders = requiredHeaders.filter((header) => !headers.includes(header));
  if (missingHeaders.length) {
    throw new Error(`Missing CSV columns: ${missingHeaders.join(', ')}.`);
  }

  const indexFor = Object.fromEntries(requiredHeaders.map((header) => [header, headers.indexOf(header)]));
  return rows.slice(1).map((cells, index) => {
    const rowNumber = index + 2;
    const field = (name) => (cells[indexFor[name]] || '').trim();
    const description = field('description');
    const type = field('type').toLowerCase();
    const category = field('category');
    const date = field('date');
    const currency = field('currency').toUpperCase();
    if (!description || !category) throw new Error(`Row ${rowNumber}: description and category are required.`);
    if (!['income', 'expense'].includes(type)) throw new Error(`Row ${rowNumber}: type must be income or expense.`);
    const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;
    if (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
      throw new Error(`Row ${rowNumber}: date must use YYYY-MM-DD format.`);
    }
    if (!SUPPORTED_CURRENCIES.includes(currency)) {
      throw new Error(`Row ${rowNumber}: unsupported currency "${currency}".`);
    }
    let amountMinor;
    try {
      amountMinor = parseAmountToMinorUnits(field('amount'), currency);
    } catch (error) {
      throw new Error(`Row ${rowNumber}: ${error.message}`);
    }
    return { description, type, category, date, currency, amountMinor };
  });
}

export function createTransactionsCsv(transactions) {
  const headers = ['description', 'type', 'category', 'date', 'amount', 'currency'];
  const escapeCell = (value) => `"${String(value).replaceAll('"', '""')}"`;
  const rows = transactions.map((transaction) => [
    transaction.description,
    transaction.type,
    transaction.category,
    transaction.date,
    transaction.amount,
    transaction.currency,
  ]);
  return [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\r\n');
}
