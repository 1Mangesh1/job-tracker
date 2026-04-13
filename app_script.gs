// ============================================================
// Google Apps Script — Job Tracker API
// ============================================================
// SETUP:
// 1. Create a Google Sheet with these headers in Row 1:
//    id | date_applied | company | role | job_url | platform | status | ctc_range | notes | last_updated
// 2. Go to Extensions → Apps Script
// 3. Paste this entire file into Code.gs
// 4. Replace SHEET_ID below with your Google Sheet ID
//    (the long string in the sheet URL between /d/ and /edit)
// 5. Deploy → New deployment → Web app
//    - Execute as: Me
//    - Who has access: Anyone
// 6. Copy the deployment URL → paste into your frontend config
// ============================================================

const SHEET_ID = 'YOUR_GOOGLE_SHEET_ID_HERE';
const SHEET_NAME = 'Sheet1'; // Change if your tab has a different name

function getSheet() {
  return SpreadsheetApp.openById(SHEET_ID).getSheetByName(SHEET_NAME);
}

// Handle GET requests (read data)
function doGet(e) {
  try {
    const sheet = getSheet();
    const data = sheet.getDataRange().getValues();
    const headers = data[0];
    const rows = data.slice(1).map(row => {
      const obj = {};
      headers.forEach((h, i) => obj[h] = row[i]);
      return obj;
    });

    // Filter by status if provided
    let filtered = rows;
    if (e && e.parameter && e.parameter.status && e.parameter.status !== 'all') {
      filtered = rows.filter(r => r.status === e.parameter.status);
    }

    // Search by company/role
    if (e && e.parameter && e.parameter.q) {
      const q = e.parameter.q.toLowerCase();
      filtered = filtered.filter(r =>
        (r.company || '').toLowerCase().includes(q) ||
        (r.role || '').toLowerCase().includes(q)
      );
    }

    return ContentService
      .createTextOutput(JSON.stringify({ success: true, data: filtered }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ success: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

// Handle POST requests (add / update)
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return ContentService
        .createTextOutput(JSON.stringify({ success: false, error: 'No POST body' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    const sheet = getSheet();
    const payload = JSON.parse(e.postData.contents);

  if (payload.action === 'add') {
    const id = Utilities.getUuid().split('-')[0];
    const now = new Date().toISOString();
    sheet.appendRow([
      id,
      payload.date_applied || now.split('T')[0],
      payload.company,
      payload.role,
      payload.job_url || '',
      payload.platform || '',
      payload.status || 'Applied',
      payload.ctc_range || '',
      payload.notes || '',
      now,
      payload.followed_up || false,
      payload.followed_up_date || ''
    ]);
    return ContentService
      .createTextOutput(JSON.stringify({ success: true, id: id }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (payload.action === 'update') {
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === payload.id) {
        // Update only provided fields
        if (payload.status) sheet.getRange(i + 1, 7).setValue(payload.status);
        if (payload.notes) sheet.getRange(i + 1, 9).setValue(payload.notes);
        if (payload.ctc_range) sheet.getRange(i + 1, 8).setValue(payload.ctc_range);
        if (payload.followed_up !== undefined) sheet.getRange(i + 1, 11).setValue(payload.followed_up);
        if (payload.followed_up_date !== undefined) sheet.getRange(i + 1, 12).setValue(payload.followed_up_date);
        // Always update last_updated
        sheet.getRange(i + 1, 10).setValue(new Date().toISOString());
        return ContentService
          .createTextOutput(JSON.stringify({ success: true, updated: payload.id }))
          .setMimeType(ContentService.MimeType.JSON);
      }
    }
    return ContentService
      .createTextOutput(JSON.stringify({ success: false, error: 'ID not found' }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (payload.action === 'delete') {
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === payload.id) {
        sheet.deleteRow(i + 1);
        return ContentService
          .createTextOutput(JSON.stringify({ success: true, deleted: payload.id }))
          .setMimeType(ContentService.MimeType.JSON);
      }
    }
  }

  return ContentService
    .createTextOutput(JSON.stringify({ success: false, error: 'Unknown action' }))
    .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ success: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}