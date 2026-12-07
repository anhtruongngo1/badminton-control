/**
 * ============================================================================
 * GOOGLE APPS SCRIPT - QUẢN LÝ QUỸ CẦU LÔNG (2-WAY SYNC WEB APP)
 * ============================================================================
 * Hướng dẫn nhanh:
 * 1. Mở Google Sheet -> Tiện ích mở rộng -> Apps Script -> Dán toàn bộ file này vào Code.gs.
 * 2. Đổi DEFAULT_API_TOKEN bên dưới (hoặc cài đặt Script Property "API_TOKEN")
 *    trùng với VITE_API_TOKEN trong file .env của ứng dụng web.
 * 3. Chọn hàm `testConnection` trên thanh công cụ -> bấm Run để kiểm tra nhận diện đủ 3 tab.
 * 4. Deploy -> New deployment -> Web app -> Execute as: Me -> Who has access: Anyone.
 * 5. Copy URL kết thúc bằng /exec dán vào VITE_APPS_SCRIPT_URL trong .env.
 */

// Token mặc định nếu bạn chưa thiết lập Script Property "API_TOKEN"
var DEFAULT_API_TOKEN = 'badminton-secret-token-2026';

// Màu nền xanh lá mặc định cho ô đã đóng quỹ / nghỉ (0đ) nếu sheet chưa có mẫu màu
var DEFAULT_PAID_BG_COLOR = '#d9ead3';

// Tên tab phụ lưu lịch sử nộp tiền & link ảnh bill (tự tạo khi có lượt nộp đầu tiên)
var PAYMENT_LOG_SHEET_NAME = 'Lịch sử nộp';

// Tên thư mục trên Google Drive lưu ảnh bill chuyển khoản
var RECEIPT_DRIVE_FOLDER_NAME = 'Bill Quy Cau Long 2026';

// ============================================================================
// WEB APP ENTRY POINTS
// ============================================================================

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    verifyToken_(params.token);

    var action = params.action || 'ping';
    if (action === 'getAll') {
      return jsonResponse_({
        ok: true,
        data: readAllData_(),
      });
    }

    return jsonResponse_({
      ok: true,
      message: 'Badminton Fund Apps Script Web App is running.',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

function doPost(e) {
  var lock = null;
  try {
    var rawBody = (e && e.postData && e.postData.contents) || '{}';
    var payload = JSON.parse(rawBody);
    verifyToken_(payload.token);

    var action = payload.action;
    if (!action) {
      throw new Error('Thiếu tham số action.');
    }

    // Các thao tác chỉ đọc không cần khoá
    if (action === 'getAll') {
      return jsonResponse_({
        ok: true,
        data: readAllData_(),
      });
    }

    // Dùng LockService tránh xung đột khi nhiều người ghi cùng lúc
    lock = LockService.getScriptLock();
    lock.waitLock(15000);

    var result;
    switch (action) {
      case 'updateFundCell':
        result = handleUpdateFundCell_(payload);
        break;
      case 'submitFundPayment':
        result = handleSubmitFundPayment_(payload);
        break;
      case 'addMember':
        result = handleAddMember_(payload);
        break;
      case 'addIncome':
        result = handleAddIncome_(payload);
        break;
      case 'updateIncome':
        result = handleUpdateIncome_(payload);
        break;
      case 'deleteIncome':
        result = handleDeleteIncome_(payload);
        break;
      case 'addExpense':
        result = handleAddExpense_(payload);
        break;
      case 'updateExpense':
        result = handleUpdateExpense_(payload);
        break;
      case 'deleteExpense':
        result = handleDeleteExpense_(payload);
        break;
      default:
        throw new Error('Action không hợp lệ: ' + action);
    }

    SpreadsheetApp.flush();

    return jsonResponse_({
      ok: true,
      result: result || null,
      data: readAllData_(),
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  } finally {
    if (lock) {
      try {
        lock.releaseLock();
      } catch (_) {
        // ignore
      }
    }
  }
}

// ============================================================================
// HÀM KIỂM TRA KẾT NỐI TRƯỚC KHI DEPLOY
// ============================================================================

function testConnection() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Logger.log('=== KIỂM TRA KẾT NỐI GOOGLE SHEET: ' + ss.getName() + ' ===');

  var fundSheet = findSheetByNormalizedName_(ss, ['tien quy']);
  var incomeSheet = findSheetByNormalizedName_(ss, ['tien thu']);
  var expenseSheet = findSheetByNormalizedName_(ss, ['tien chi']);

  Logger.log('1. Tab Tiền Quỹ: ' + (fundSheet ? 'OK (' + fundSheet.getName() + ')' : 'KHÔNG TÌM THẤY'));
  Logger.log('2. Tab Tiền Thu: ' + (incomeSheet ? 'OK (' + incomeSheet.getName() + ')' : 'KHÔNG TÌM THẤY'));
  Logger.log('3. Tab Tiền Chi: ' + (expenseSheet ? 'OK (' + expenseSheet.getName() + ')' : 'KHÔNG TÌM THẤY'));

  if (!fundSheet || !incomeSheet || !expenseSheet) {
    throw new Error('Thiếu ít nhất 1 trong 3 tab bắt buộc (Tiền Qũy / Tiền Thu / Tiền chi).');
  }

  var fundData = readFundSheet_(fundSheet);
  Logger.log('--- Chi tiết Tab Tiền Quỹ ---');
  Logger.log('Header row: ' + fundData.layout.headerRow + ', cột Tên: ' + fundData.layout.nameCol + ', cột Tổng: ' + fundData.layout.totalCol);
  Logger.log('Số thành viên: ' + fundData.members.length + ', Nguồn thu khác: ' + fundData.otherSources.length);
  Logger.log('Tổng kết quỹ đọc từ sheet: ' + JSON.stringify(fundData.summary));

  var incomeData = readIncomeSheet_(incomeSheet);
  Logger.log('--- Chi tiết Tab Tiền Thu ---');
  Logger.log('Header row: ' + incomeData.layout.headerRow + ', phạm vi cột: ' + incomeData.layout.tableStartCol + '..' + incomeData.layout.tableEndCol);
  Logger.log('Số dòng thu: ' + incomeData.items.length);
  Logger.log('Dropdown Số lượng: ' + JSON.stringify(incomeData.quantityOptions));

  var expenseData = readExpenseSheet_(expenseSheet);
  Logger.log('--- Chi tiết Tab Tiền Chi ---');
  Logger.log('Header row: ' + expenseData.layout.headerRow + ', phạm vi cột: ' + expenseData.layout.tableStartCol + '..' + expenseData.layout.tableEndCol);
  Logger.log('Số dòng chi: ' + expenseData.items.length);
  Logger.log('Dropdown Nội Dung chi: ' + JSON.stringify(expenseData.categoryOptions));

  // Kiểm tra quyền Google Drive để lưu hình ảnh nộp tiền (bill chuyển khoản)
  try {
    var rootName = DriveApp.getRootFolder().getName();
    Logger.log('4. Google Drive (lưu ảnh bill): OK (' + rootName + ')');
  } catch (driveErr) {
    Logger.log('4. Google Drive: CHƯA CẤP QUYỀN (' + driveErr.message + ')');
  }

  Logger.log('=== KIỂM TRA HOÀN TẤT - TẤT CẢ ĐỀU HỢP LỆ ===');
}

// ============================================================================
// ĐỌC TOÀN BỘ DỮ LIỆU 3 TAB
// ============================================================================

function readAllData_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var fundSheet = requireSheet_(ss, ['tien quy'], 'Tiền Qũy / Tiền Quỹ');
  var incomeSheet = requireSheet_(ss, ['tien thu'], 'Tiền Thu');
  var expenseSheet = requireSheet_(ss, ['tien chi'], 'Tiền chi');

  var fundParsed = readFundSheet_(fundSheet);
  var incomeParsed = readIncomeSheet_(incomeSheet);
  var expenseParsed = readExpenseSheet_(expenseSheet);
  var payments = readPaymentLogs_(ss);

  return {
    fund: {
      sheetName: fundSheet.getName(),
      members: fundParsed.members,
      otherSources: fundParsed.otherSources,
      monthlyTotals: fundParsed.monthlyTotals,
      summary: fundParsed.summary,
      payments: payments,
    },
    income: {
      sheetName: incomeSheet.getName(),
      items: incomeParsed.items,
      quantityOptions: incomeParsed.quantityOptions,
    },
    expense: {
      sheetName: expenseSheet.getName(),
      items: expenseParsed.items,
      categoryOptions: expenseParsed.categoryOptions,
    },
    meta: {
      spreadsheetName: ss.getName(),
      syncedAt: new Date().toISOString(),
    },
  };
}

// ============================================================================
// XỬ LÝ TAB TIỀN QUỸ
// ============================================================================

function detectFundLayout_(sheet) {
  var lastRow = Math.max(sheet.getLastRow(), 1);
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var scanRows = Math.min(lastRow, 15);
  var values = sheet.getRange(1, 1, scanRows, lastCol).getDisplayValues();

  for (var r = 0; r < values.length; r++) {
    var row = values[r];
    var nameCol = -1;
    var totalCol = -1;
    var monthCols = {};
    var monthCount = 0;

    for (var c = 0; c < row.length; c++) {
      var norm = normalizeText_(row[c]);
      if (!norm) continue;

      if (norm === 'ten' || norm === 'thanh vien' || norm === 'ho ten') {
        nameCol = c + 1;
      } else if (norm === 'tong' || norm === 'tong cong') {
        totalCol = c + 1;
      } else {
        var m = parseMonthHeader_(norm);
        if (m >= 1 && m <= 12) {
          monthCols[m] = c + 1;
          monthCount++;
        }
      }
    }

    if (nameCol !== -1 && monthCount >= 3) {
      return {
        headerRow: r + 1,
        nameCol: nameCol,
        monthCols: monthCols,
        totalCol: totalCol,
        lastRow: lastRow,
        lastCol: lastCol,
      };
    }
  }

  throw new Error('Không tìm thấy dòng tiêu đề (Tên, T01..T12, Tổng) trong tab ' + sheet.getName());
}

function readFundSheet_(sheet) {
  var layout = detectFundLayout_(sheet);
  var allValues = sheet.getRange(1, 1, layout.lastRow, layout.lastCol).getValues();
  var allDisplay = sheet.getRange(1, 1, layout.lastRow, layout.lastCol).getDisplayValues();
  var allBgs = sheet.getRange(1, 1, layout.lastRow, layout.lastCol).getBackgrounds();

  var members = [];
  var otherSources = [];
  var monthlyTotals = {};
  for (var mIdx = 1; mIdx <= 12; mIdx++) {
    monthlyTotals[mIdx] = 0;
  }

  var matrixTotalRow = -1;
  var matrixEndRow = layout.headerRow;
  var detectedPaidBg = null;

  for (var r = layout.headerRow; r < allValues.length; r++) {
    var rowNum = r + 1;
    var rawName = String(allDisplay[r][layout.nameCol - 1] || '').trim();
    var normName = normalizeText_(rawName);

    // Gặp dòng Tổng đóng / Tổng cộng -> kết thúc ma trận
    if (
      normName === 'tong dong' ||
      normName === 'tong cong' ||
      normName === 'tong' ||
      normName.indexOf('tong dong') === 0
    ) {
      matrixTotalRow = rowNum;
      matrixEndRow = rowNum;
      break;
    }

    // Nếu gặp nhãn thuộc bảng tổng kết (Tổng 2025...) -> kết thúc ma trận
    if (
      normName.indexOf('tong 202') === 0 ||
      normName.indexOf('tong chi') === 0 ||
      normName.indexOf('tong vang lai') === 0 ||
      normName.indexOf('tong con lai') === 0
    ) {
      matrixEndRow = rowNum - 1;
      break;
    }

    // Kiểm tra dòng trống hoàn toàn trong phạm vi ma trận
    if (!rawName) {
      var hasAnyMonthValue = false;
      for (var mc = 1; mc <= 12; mc++) {
        var colIdx = layout.monthCols[mc];
        if (colIdx && String(allDisplay[r][colIdx - 1] || '').trim() !== '') {
          hasAnyMonthValue = true;
          break;
        }
      }
      if (!hasAnyMonthValue) {
        // Nếu đã đọc được dữ liệu (đặc biệt là Pass sân/Trợ cấp) thì coi như hết bảng ma trận
        if (members.length > 0 || otherSources.length > 0) {
          matrixEndRow = rowNum - 1;
          break;
        }
        continue;
      }
      continue;
    }

    var months = {};
    var computedRowTotal = 0;

    for (var m = 1; m <= 12; m++) {
      var mCol = layout.monthCols[m];
      if (!mCol) {
        months[m] = null;
        continue;
      }
      var cellVal = allValues[r][mCol - 1];
      var cellDisp = String(allDisplay[r][mCol - 1] || '').trim();
      var parsed = parseNullableNumber_(cellVal, cellDisp);
      months[m] = parsed;

      if (parsed !== null) {
        computedRowTotal += parsed;
        monthlyTotals[m] += parsed;
        if (!detectedPaidBg) {
          var bg = String(allBgs[r][mCol - 1] || '').toLowerCase();
          if (bg && bg !== '#ffffff' && bg !== 'white') {
            detectedPaidBg = bg;
          }
        }
      }
    }

    var sheetRowTotal = computedRowTotal;
    if (layout.totalCol !== -1) {
      var rawTotal = parseNullableNumber_(
        allValues[r][layout.totalCol - 1],
        String(allDisplay[r][layout.totalCol - 1] || '').trim()
      );
      if (rawTotal !== null) {
        sheetRowTotal = rawTotal;
      }
    }

    var item = {
      rowNumber: rowNum,
      name: rawName,
      months: months,
      total: sheetRowTotal,
    };

    if (isOtherFundSource_(normName)) {
      item.type = 'other';
      otherSources.push(item);
    } else {
      item.type = 'member';
      members.push(item);
    }

    matrixEndRow = rowNum;
  }

  // Đọc giá trị Tổng đóng từ dòng tổng ngay dưới ma trận (nếu có)
  var matrixGrandTotal = 0;
  for (var k = 1; k <= 12; k++) {
    matrixGrandTotal += monthlyTotals[k];
  }
  if (matrixTotalRow !== -1 && layout.totalCol !== -1) {
    var totalCellNum = parseNullableNumber_(
      allValues[matrixTotalRow - 1][layout.totalCol - 1],
      String(allDisplay[matrixTotalRow - 1][layout.totalCol - 1] || '').trim()
    );
    if (totalCellNum !== null) {
      matrixGrandTotal = totalCellNum;
    }
  }

  // Đọc bảng tổng kết quỹ bên dưới bảng ma trận (CHỈ ĐỌC)
  var summary = {
    total2025: null,
    expense2025: null,
    totalFund2026: null,
    totalDropIn: null,
    totalExpense: null,
    balance: null,
  };

  var summaryStartRow = Math.max(matrixEndRow, layout.headerRow + 1);
  for (var sr = summaryStartRow - 1; sr < allValues.length; sr++) {
    for (var sc = 0; sc < allDisplay[sr].length; sc++) {
      var labelNorm = normalizeText_(allDisplay[sr][sc]);
      if (!labelNorm) continue;

      var key = matchSummaryLabel_(labelNorm);
      if (!key) continue;

      // Tìm giá trị số đầu tiên nằm bên phải ô nhãn trên cùng một dòng
      var foundVal = findNumericToRight_(allValues[sr], allDisplay[sr], sc + 1);
      if (foundVal !== null && summary[key] === null) {
        summary[key] = foundVal;
      }
    }
  }

  if (summary.totalFund2026 === null) {
    summary.totalFund2026 = matrixGrandTotal;
  }

  return {
    layout: layout,
    members: members,
    otherSources: otherSources,
    monthlyTotals: monthlyTotals,
    matrixTotalRow: matrixTotalRow,
    detectedPaidBg: detectedPaidBg || DEFAULT_PAID_BG_COLOR,
    summary: summary,
  };
}

function handleUpdateFundCell_(payload) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = requireSheet_(ss, ['tien quy'], 'Tiền Qũy / Tiền Quỹ');
  var fundData = readFundSheet_(sheet);
  var layout = fundData.layout;

  var rowNumber = Number(payload.rowNumber);
  var monthIndex = Number(payload.monthIndex);
  var memberName = String(payload.memberName || '').trim();

  if (!rowNumber || rowNumber <= layout.headerRow) {
    throw new Error('Số dòng không hợp lệ.');
  }
  if (!monthIndex || monthIndex < 1 || monthIndex > 12 || !layout.monthCols[monthIndex]) {
    throw new Error('Tháng không hợp lệ: ' + monthIndex);
  }

  // Kiểm tra tên dòng trên sheet khớp với dữ liệu gửi lên để tránh ghi nhầm dòng
  var currentName = String(sheet.getRange(rowNumber, layout.nameCol).getDisplayValue() || '').trim();
  if (memberName && normalizeText_(currentName) !== normalizeText_(memberName)) {
    throw new Error(
      'Dữ liệu trên Google Sheet đã thay đổi (dòng ' +
        rowNumber +
        ' đang là "' +
        currentName +
        '" thay vì "' +
        memberName +
        '"). Vui lòng bấm Làm mới và thử lại.'
    );
  }

  var targetCell = sheet.getRange(rowNumber, layout.monthCols[monthIndex]);
  var rawValue = payload.value;

  if (rawValue === null || rawValue === '' || typeof rawValue === 'undefined') {
    targetCell.clearContent();
    targetCell.clearNote();
    targetCell.setBackground('#ffffff');
    deletePaymentLogsForCell_(ss, currentName || memberName, monthIndex);
  } else {
    var numValue = Number(rawValue);
    if (isNaN(numValue) || numValue < 0) {
      throw new Error('Số tiền không hợp lệ: ' + rawValue);
    }
    targetCell.setValue(numValue);
    targetCell.setNumberFormat('#,##0');
    targetCell.setBackground(fundData.detectedPaidBg || DEFAULT_PAID_BG_COLOR);
  }

  return {
    rowNumber: rowNumber,
    monthIndex: monthIndex,
    value: rawValue === null || rawValue === '' || typeof rawValue === 'undefined' ? null : Number(rawValue),
  };
}

function handleAddMember_(payload) {
  var name = String(payload.name || '').trim();
  if (!name) {
    throw new Error('Vui lòng nhập tên thành viên.');
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = requireSheet_(ss, ['tien quy'], 'Tiền Qũy / Tiền Quỹ');
  var fundData = readFundSheet_(sheet);
  var layout = fundData.layout;

  var normNewName = normalizeText_(name);
  var allExisting = fundData.members.concat(fundData.otherSources);
  for (var i = 0; i < allExisting.length; i++) {
    if (normalizeText_(allExisting[i].name) === normNewName) {
      throw new Error('Thành viên "' + name + '" đã tồn tại trong bảng Tiền Quỹ.');
    }
  }

  // Xác định vị trí chèn: ngay phía trên dòng Pass sân (hoặc nguồn thu khác đầu tiên)
  var insertBeforeRow = -1;
  for (var j = 0; j < fundData.otherSources.length; j++) {
    if (normalizeText_(fundData.otherSources[j].name).indexOf('pass san') !== -1) {
      insertBeforeRow = fundData.otherSources[j].rowNumber;
      break;
    }
  }
  if (insertBeforeRow === -1 && fundData.otherSources.length > 0) {
    insertBeforeRow = fundData.otherSources[0].rowNumber;
  }
  if (insertBeforeRow === -1 && fundData.matrixTotalRow !== -1) {
    insertBeforeRow = fundData.matrixTotalRow;
  }
  if (insertBeforeRow === -1) {
    var lastMember = fundData.members[fundData.members.length - 1];
    insertBeforeRow = lastMember ? lastMember.rowNumber + 1 : layout.headerRow + 1;
  }

  // Chèn dòng mới ngay trước dòng mục tiêu để tự động mở rộng vùng SUM của Tổng đóng
  sheet.insertRowBefore(insertBeforeRow);
  var newRow = insertBeforeRow;
  var templateRow = newRow - 1;

  // Xác định phạm vi cột của bảng ma trận
  var tableStartCol = layout.nameCol;
  var tableEndCol = layout.totalCol !== -1 ? layout.totalCol : layout.nameCol;
  for (var m = 1; m <= 12; m++) {
    if (layout.monthCols[m]) {
      tableStartCol = Math.min(tableStartCol, layout.monthCols[m]);
      tableEndCol = Math.max(tableEndCol, layout.monthCols[m]);
    }
  }
  var tableWidth = tableEndCol - tableStartCol + 1;

  // Copy định dạng và công thức cột Tổng từ dòng thành viên phía trên
  if (templateRow > layout.headerRow) {
    sheet
      .getRange(templateRow, tableStartCol, 1, tableWidth)
      .copyTo(
        sheet.getRange(newRow, tableStartCol, 1, tableWidth),
        SpreadsheetApp.CopyPasteType.PASTE_FORMAT,
        false
      );

    if (layout.totalCol !== -1) {
      sheet
        .getRange(templateRow, layout.totalCol)
        .copyTo(
          sheet.getRange(newRow, layout.totalCol),
          SpreadsheetApp.CopyPasteType.PASTE_FORMULA,
          false
        );
    }
  }

  // Ghi tên thành viên mới và để trống các ô tháng (nền trắng)
  sheet.getRange(newRow, layout.nameCol).setValue(name);
  for (var m2 = 1; m2 <= 12; m2++) {
    if (layout.monthCols[m2]) {
      var mCell = sheet.getRange(newRow, layout.monthCols[m2]);
      mCell.clearContent();
      mCell.setBackground('#ffffff');
    }
  }

  return {
    rowNumber: newRow,
    name: name,
  };
}

// ============================================================================
// NỘP TIỀN QUỸ KÈM HÌNH ẢNH BILL (LƯU DRIVE + TAB LỊCH SỬ NỘP)
// ============================================================================

function handleSubmitFundPayment_(payload) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var fundSheet = requireSheet_(ss, ['tien quy'], 'Tiền Qũy / Tiền Quỹ');
  var fundData = readFundSheet_(fundSheet);
  var layout = fundData.layout;

  var memberName = String(payload.memberName || '').trim();
  var monthIndex = Number(payload.monthIndex);
  var amount = Number(payload.amount);
  var note = String(payload.note || '').trim();

  if (!memberName) {
    throw new Error('Vui lòng chọn người nộp tiền.');
  }
  if (!monthIndex || monthIndex < 1 || monthIndex > 12 || !layout.monthCols[monthIndex]) {
    throw new Error('Tháng nộp không hợp lệ: ' + monthIndex);
  }
  if (isNaN(amount) || amount < 0) {
    throw new Error('Số tiền nộp không hợp lệ.');
  }

  // Tìm đúng dòng thành viên trên tab Tiền Qũy
  var targetRow = Number(payload.rowNumber) || -1;
  var normTarget = normalizeText_(memberName);
  var matched = null;

  var allRows = fundData.members.concat(fundData.otherSources);
  for (var i = 0; i < allRows.length; i++) {
    if (allRows[i].rowNumber === targetRow && normalizeText_(allRows[i].name) === normTarget) {
      matched = allRows[i];
      break;
    }
  }
  if (!matched) {
    for (var j = 0; j < allRows.length; j++) {
      if (normalizeText_(allRows[j].name) === normTarget) {
        matched = allRows[j];
        break;
      }
    }
  }
  if (!matched) {
    throw new Error('Không tìm thấy thành viên "' + memberName + '" trong bảng Tiền Quỹ.');
  }

  // Không cho ghi đè nếu thành viên đã đóng tiền (> 0) cho tháng này
  var existingMonthVal = matched.months[monthIndex];
  if (existingMonthVal !== null && existingMonthVal !== undefined && Number(existingMonthVal) > 0) {
    throw new Error(
      matched.name +
        ' đã đóng quỹ T' +
        ('0' + monthIndex).slice(-2) +
        ' rồi, không thể nộp trùng hoặc ghi đè.'
    );
  }

  // Upload hình ảnh bill lên Google Drive (nếu có đính kèm)
  var uploaded = null;
  if (payload.imageBase64) {
    uploaded = saveReceiptImageToDrive_({
      base64: payload.imageBase64,
      mimeType: payload.imageMimeType || 'image/jpeg',
      memberName: matched.name,
      monthIndex: monthIndex,
      amount: amount,
    });
  }

  // 1. Cập nhật số tiền & màu nền ô tháng trên tab Tiền Qũy
  var targetCell = fundSheet.getRange(matched.rowNumber, layout.monthCols[monthIndex]);
  targetCell.setValue(amount);
  targetCell.setNumberFormat('#,##0');
  targetCell.setBackground(fundData.detectedPaidBg || DEFAULT_PAID_BG_COLOR);

  // Ghi chú (Note) trên ô để mở trực tiếp trên Google Sheet cũng thấy thông tin + link bill
  var tz = ss.getSpreadsheetTimeZone();
  var now = new Date();
  var timeDisplay = Utilities.formatDate(now, tz, 'dd/MM/yyyy HH:mm');
  var cellNoteLines = ['Nộp quỹ: ' + amount.toLocaleString('en-US') + 'đ lúc ' + timeDisplay];
  if (note) cellNoteLines.push('Ghi chú: ' + note);
  if (uploaded && uploaded.driveUrl) cellNoteLines.push('Ảnh bill: ' + uploaded.driveUrl);
  targetCell.setNote(cellNoteLines.join('\n'));

  // 2. Ghi lịch sử vào tab phụ "Lịch sử nộp" (không ảnh hưởng 3 tab chính)
  var logSheet = getOrCreatePaymentLogSheet_(ss);
  var monthLabel = 'T' + ('0' + monthIndex).slice(-2);
  logSheet.appendRow([
    now,
    matched.name,
    monthLabel,
    amount,
    note,
    uploaded ? uploaded.driveUrl : '',
    uploaded ? uploaded.imageUrl : '',
  ]);
  var appendedRow = logSheet.getLastRow();
  logSheet.getRange(appendedRow, 1).setNumberFormat('dd/MM/yyyy HH:mm');
  logSheet.getRange(appendedRow, 4).setNumberFormat('#,##0');

  return {
    rowNumber: matched.rowNumber,
    memberName: matched.name,
    monthIndex: monthIndex,
    amount: amount,
    driveUrl: uploaded ? uploaded.driveUrl : '',
    imageUrl: uploaded ? uploaded.imageUrl : '',
  };
}

function getOrCreatePaymentLogSheet_(ss) {
  var sheet = findSheetByNormalizedName_(ss, ['lich su nop']);
  if (sheet) return sheet;

  sheet = ss.insertSheet(PAYMENT_LOG_SHEET_NAME);
  var headers = [
    'Thời gian',
    'Người nộp',
    'Tháng',
    'Số tiền',
    'Ghi chú',
    'Link ảnh',
    'Ảnh hiển thị',
  ];
  var headerRange = sheet.getRange(1, 1, 1, headers.length);
  headerRange.setValues([headers]);
  headerRange.setFontWeight('bold');
  headerRange.setBackground('#d9ead3');
  sheet.setFrozenRows(1);
  return sheet;
}

function readPaymentLogs_(ss) {
  var sheet = findSheetByNormalizedName_(ss, ['lich su nop']);
  if (!sheet) return [];

  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  var tz = ss.getSpreadsheetTimeZone();
  var numCols = Math.min(Math.max(sheet.getLastColumn(), 7), 10);
  var values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  var display = sheet.getRange(2, 1, lastRow - 1, numCols).getDisplayValues();
  var logs = [];

  for (var i = 0; i < values.length; i++) {
    var memberName = String(display[i][1] || '').trim();
    var monthStr = String(display[i][2] || '').trim();
    if (!memberName || !monthStr) continue;

    var monthIndex = parseMonthHeader_(normalizeText_(monthStr));
    if (monthIndex < 1 || monthIndex > 12) continue;

    var rawTime = values[i][0];
    var timeStr =
      rawTime instanceof Date && !isNaN(rawTime.getTime())
        ? Utilities.formatDate(rawTime, tz, 'dd/MM/yyyy HH:mm')
        : String(display[i][0] || '').trim();

    var amount = parseNullableNumber_(values[i][3], String(display[i][3] || '').trim());
    if (amount === null) amount = 0;

    logs.push({
      id: 'log-' + (i + 2),
      createdAt: timeStr,
      memberName: memberName,
      monthIndex: monthIndex,
      amount: amount,
      note: String(display[i][4] || '').trim(),
      driveUrl: String(display[i][5] || '').trim(),
      imageUrl: String(display[i][6] || '').trim() || String(display[i][5] || '').trim(),
    });
  }

  return logs;
}

function deletePaymentLogsForCell_(ss, memberName, monthIndex) {
  var sheet = findSheetByNormalizedName_(ss, ['lich su nop']);
  if (!sheet) return;

  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return;

  var normTargetName = normalizeText_(memberName);
  var display = sheet.getRange(2, 1, lastRow - 1, 3).getDisplayValues();

  // Duyệt từ dưới lên để xoá không làm lệch chỉ số dòng
  for (var i = display.length - 1; i >= 0; i--) {
    var rowName = normalizeText_(display[i][1]);
    var rowMonth = parseMonthHeader_(normalizeText_(display[i][2]));
    if (rowName === normTargetName && rowMonth === Number(monthIndex)) {
      sheet.deleteRow(i + 2);
    }
  }
}

function saveReceiptImageToDrive_(opts) {
  var cleanBase64 = String(opts.base64 || '').replace(/^data:[^;]+;base64,/, '');
  if (!cleanBase64) return null;

  var bytes = Utilities.base64Decode(cleanBase64);
  var mimeType = opts.mimeType || 'image/jpeg';
  var ext = mimeType.indexOf('png') !== -1 ? 'png' : mimeType.indexOf('webp') !== -1 ? 'webp' : 'jpg';

  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var stamp = Utilities.formatDate(new Date(), tz, 'yyyyMMdd_HHmmss');
  var safeName = normalizeText_(opts.memberName).replace(/[^a-z0-9]+/g, '_');
  var monthTag = 'T' + ('0' + opts.monthIndex).slice(-2);
  var fileName = monthTag + '_' + safeName + '_' + opts.amount + '_' + stamp + '.' + ext;

  var folder = getOrCreateReceiptFolder_();
  var blob = Utilities.newBlob(bytes, mimeType, fileName);
  var file = folder.createFile(blob);

  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (_) {
    // Một số tài khoản Workspace giới hạn chia sẻ công khai; vẫn trả về link Drive nội bộ
  }

  var fileId = file.getId();
  return {
    fileId: fileId,
    driveUrl: 'https://drive.google.com/file/d/' + fileId + '/view',
    imageUrl: 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w1200',
  };
}

function getOrCreateReceiptFolder_() {
  var iter = DriveApp.getFoldersByName(RECEIPT_DRIVE_FOLDER_NAME);
  if (iter.hasNext()) {
    return iter.next();
  }
  return DriveApp.createFolder(RECEIPT_DRIVE_FOLDER_NAME);
}

// ============================================================================
// XỬ LÝ TAB TIỀN THU (VÃNG LAI & KHÁC)
// ============================================================================

function detectIncomeLayout_(sheet) {
  var lastRow = Math.max(sheet.getLastRow(), 1);
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var scanRows = Math.min(lastRow, 10);
  var values = sheet.getRange(1, 1, scanRows, lastCol).getDisplayValues();

  for (var r = 0; r < values.length; r++) {
    var row = values[r];
    var dateCol = -1;
    var noteCol = -1;
    var quantityCol = -1;
    var amountCol = -1;

    for (var c = 0; c < row.length; c++) {
      var norm = normalizeText_(row[c]);
      if (!norm) continue;

      if (norm === 'thoi gian' || norm === 'ngay') {
        dateCol = c + 1;
      } else if (norm === 'note' || norm === 'ghi chu') {
        noteCol = c + 1;
      } else if (norm === 'so luong' || norm === 'sl') {
        quantityCol = c + 1;
      } else if (norm === 'so tien' || norm === 'thanh tien') {
        amountCol = c + 1;
      }
    }

    if (dateCol !== -1 && amountCol !== -1) {
      var cols = [dateCol, amountCol];
      if (noteCol !== -1) cols.push(noteCol);
      if (quantityCol !== -1) cols.push(quantityCol);
      var startCol = Math.min.apply(null, cols);
      var endCol = Math.max.apply(null, cols);

      return {
        headerRow: r + 1,
        dateCol: dateCol,
        noteCol: noteCol !== -1 ? noteCol : dateCol + 1,
        quantityCol: quantityCol !== -1 ? quantityCol : dateCol + 2,
        amountCol: amountCol,
        tableStartCol: startCol,
        tableEndCol: endCol,
        tableWidth: endCol - startCol + 1,
        lastRow: lastRow,
      };
    }
  }

  throw new Error('Không tìm thấy dòng tiêu đề (Thời gian, Note, Số lượng, Số tiền) trong tab ' + sheet.getName());
}

function readIncomeSheet_(sheet) {
  var layout = detectIncomeLayout_(sheet);
  var tz = sheet.getParent().getSpreadsheetTimeZone();
  var items = [];
  var lastDataRow = layout.headerRow;

  if (layout.lastRow > layout.headerRow) {
    var numRows = layout.lastRow - layout.headerRow;
    var range = sheet.getRange(layout.headerRow + 1, layout.tableStartCol, numRows, layout.tableWidth);
    var values = range.getValues();
    var display = range.getDisplayValues();

    var dateOffset = layout.dateCol - layout.tableStartCol;
    var noteOffset = layout.noteCol - layout.tableStartCol;
    var qtyOffset = layout.quantityCol - layout.tableStartCol;
    var amountOffset = layout.amountCol - layout.tableStartCol;

    for (var i = 0; i < values.length; i++) {
      var rowNum = layout.headerRow + 1 + i;
      var rawDate = values[i][dateOffset];
      var dispDate = String(display[i][dateOffset] || '').trim();
      var note = String(display[i][noteOffset] || '').trim();
      var quantity = String(display[i][qtyOffset] || '').trim();
      var rawAmount = values[i][amountOffset];
      var dispAmount = String(display[i][amountOffset] || '').trim();

      // Bỏ qua dòng hoàn toàn trống trong phạm vi bảng
      if (!dispDate && !note && !quantity && !dispAmount) {
        continue;
      }

      // Bỏ qua nếu là dòng tổng kết nằm dưới cùng
      var normDate = normalizeText_(dispDate);
      var normNote = normalizeText_(note);
      if (normDate.indexOf('tong') === 0 || (!dispDate && normNote.indexOf('tong') === 0)) {
        continue;
      }

      var formattedDate = formatDateValue_(rawDate, dispDate, tz);
      var parsedAmount = parseNullableNumber_(rawAmount, dispAmount);
      if (parsedAmount === null) parsedAmount = 0;

      lastDataRow = rowNum;
      items.push({
        rowNumber: rowNum,
        date: formattedDate,
        note: note,
        quantity: quantity,
        amount: parsedAmount,
      });
    }
  }

  var quantityOptions = readDropdownOptions_(
    sheet,
    layout.quantityCol,
    layout.headerRow + 1,
    Math.max(layout.lastRow, layout.headerRow + 15),
    ['1 người', '2 người', '3 người', '4 người', '5 người', 'Khác']
  );

  // Gộp thêm các giá trị đang có thực tế trên sheet nếu chưa nằm trong validation
  for (var k = 0; k < items.length; k++) {
    if (items[k].quantity && quantityOptions.indexOf(items[k].quantity) === -1) {
      quantityOptions.push(items[k].quantity);
    }
  }

  layout.lastDataRow = lastDataRow;

  return {
    layout: layout,
    items: items,
    quantityOptions: quantityOptions,
  };
}

function handleAddIncome_(payload) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = requireSheet_(ss, ['tien thu'], 'Tiền Thu');
  var parsed = readIncomeSheet_(sheet);
  var layout = parsed.layout;

  var dateStr = String(payload.date || '').trim();
  var dateObj = parseDdMmYyyy_(dateStr);
  if (!dateObj) {
    throw new Error('Định dạng ngày không hợp lệ (cần dd/MM/yyyy): ' + dateStr);
  }
  var note = String(payload.note || '').trim();
  var quantity = String(payload.quantity || '').trim();
  var amount = Number(payload.amount);
  if (isNaN(amount) || amount < 0) {
    throw new Error('Số tiền không hợp lệ.');
  }

  var targetRow = layout.lastDataRow + 1;
  copyRowFormatAndValidation_(sheet, layout, targetRow);

  sheet.getRange(targetRow, layout.dateCol).setValue(dateObj).setNumberFormat('dd/MM/yyyy');
  sheet.getRange(targetRow, layout.noteCol).setValue(note);
  sheet.getRange(targetRow, layout.quantityCol).setValue(quantity);
  sheet.getRange(targetRow, layout.amountCol).setValue(amount).setNumberFormat('#,##0');

  return { rowNumber: targetRow };
}

function handleUpdateIncome_(payload) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = requireSheet_(ss, ['tien thu'], 'Tiền Thu');
  var layout = detectIncomeLayout_(sheet);
  var tz = ss.getSpreadsheetTimeZone();

  var rowNumber = Number(payload.rowNumber);
  if (!rowNumber || rowNumber <= layout.headerRow) {
    throw new Error('Số dòng không hợp lệ.');
  }

  verifyTableRowMatch_(sheet, layout, rowNumber, payload.expected, tz);

  var data = payload.data || {};
  var dateObj = parseDdMmYyyy_(String(data.date || '').trim());
  if (!dateObj) {
    throw new Error('Định dạng ngày không hợp lệ (cần dd/MM/yyyy).');
  }
  var amount = Number(data.amount);
  if (isNaN(amount) || amount < 0) {
    throw new Error('Số tiền không hợp lệ.');
  }

  sheet.getRange(rowNumber, layout.dateCol).setValue(dateObj).setNumberFormat('dd/MM/yyyy');
  sheet.getRange(rowNumber, layout.noteCol).setValue(String(data.note || '').trim());
  sheet.getRange(rowNumber, layout.quantityCol).setValue(String(data.quantity || '').trim());
  sheet.getRange(rowNumber, layout.amountCol).setValue(amount).setNumberFormat('#,##0');

  return { rowNumber: rowNumber };
}

function handleDeleteIncome_(payload) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = requireSheet_(ss, ['tien thu'], 'Tiền Thu');
  var layout = detectIncomeLayout_(sheet);
  var tz = ss.getSpreadsheetTimeZone();

  var rowNumber = Number(payload.rowNumber);
  if (!rowNumber || rowNumber <= layout.headerRow) {
    throw new Error('Số dòng không hợp lệ.');
  }

  verifyTableRowMatch_(sheet, layout, rowNumber, payload.expected, tz);

  // AN TOÀN: Chỉ xoá đúng vùng cột của bảng, tuyệt đối KHÔNG dùng sheet.deleteRow()
  sheet
    .getRange(rowNumber, layout.tableStartCol, 1, layout.tableWidth)
    .deleteCells(SpreadsheetApp.Dimension.ROWS);

  return { deletedRow: rowNumber };
}

// ============================================================================
// XỬ LÝ TAB TIỀN CHI
// ============================================================================

function detectExpenseLayout_(sheet) {
  var lastRow = Math.max(sheet.getLastRow(), 1);
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var scanRows = Math.min(lastRow, 10);
  var values = sheet.getRange(1, 1, scanRows, lastCol).getDisplayValues();

  for (var r = 0; r < values.length; r++) {
    var row = values[r];
    var dateCol = -1;
    var noteCol = -1;
    var categoryCol = -1;
    var amountCol = -1;

    for (var c = 0; c < row.length; c++) {
      var norm = normalizeText_(row[c]);
      if (!norm) continue;

      if (norm === 'thoi gian' || norm === 'ngay') {
        dateCol = c + 1;
      } else if (norm === 'note' || norm === 'ghi chu') {
        noteCol = c + 1;
      } else if (norm === 'noi dung chi' || norm === 'noi dung' || norm === 'hang muc') {
        categoryCol = c + 1;
      } else if (norm === 'so tien' || norm === 'thanh tien') {
        amountCol = c + 1;
      }
    }

    if (dateCol !== -1 && amountCol !== -1) {
      var cols = [dateCol, amountCol];
      if (noteCol !== -1) cols.push(noteCol);
      if (categoryCol !== -1) cols.push(categoryCol);
      var startCol = Math.min.apply(null, cols);
      var endCol = Math.max.apply(null, cols);

      return {
        headerRow: r + 1,
        dateCol: dateCol,
        noteCol: noteCol !== -1 ? noteCol : dateCol + 1,
        categoryCol: categoryCol !== -1 ? categoryCol : dateCol + 2,
        amountCol: amountCol,
        tableStartCol: startCol,
        tableEndCol: endCol,
        tableWidth: endCol - startCol + 1,
        lastRow: lastRow,
      };
    }
  }

  throw new Error('Không tìm thấy dòng tiêu đề (Thời gian, Note, Nội Dung chi, Số tiền) trong tab ' + sheet.getName());
}

function readExpenseSheet_(sheet) {
  var layout = detectExpenseLayout_(sheet);
  var tz = sheet.getParent().getSpreadsheetTimeZone();
  var items = [];
  var lastDataRow = layout.headerRow;

  if (layout.lastRow > layout.headerRow) {
    var numRows = layout.lastRow - layout.headerRow;
    var range = sheet.getRange(layout.headerRow + 1, layout.tableStartCol, numRows, layout.tableWidth);
    var values = range.getValues();
    var display = range.getDisplayValues();

    var dateOffset = layout.dateCol - layout.tableStartCol;
    var noteOffset = layout.noteCol - layout.tableStartCol;
    var catOffset = layout.categoryCol - layout.tableStartCol;
    var amountOffset = layout.amountCol - layout.tableStartCol;

    for (var i = 0; i < values.length; i++) {
      var rowNum = layout.headerRow + 1 + i;
      var rawDate = values[i][dateOffset];
      var dispDate = String(display[i][dateOffset] || '').trim();
      var note = String(display[i][noteOffset] || '').trim();
      var category = String(display[i][catOffset] || '').trim();
      var rawAmount = values[i][amountOffset];
      var dispAmount = String(display[i][amountOffset] || '').trim();

      if (!dispDate && !note && !category && !dispAmount) {
        continue;
      }

      var normDate = normalizeText_(dispDate);
      var normNote = normalizeText_(note);
      if (normDate.indexOf('tong') === 0 || (!dispDate && normNote.indexOf('tong') === 0)) {
        continue;
      }

      var formattedDate = formatDateValue_(rawDate, dispDate, tz);
      var parsedAmount = parseNullableNumber_(rawAmount, dispAmount);
      if (parsedAmount === null) parsedAmount = 0;

      lastDataRow = rowNum;
      items.push({
        rowNumber: rowNum,
        date: formattedDate,
        note: note,
        category: category,
        amount: parsedAmount,
      });
    }
  }

  var categoryOptions = readDropdownOptions_(
    sheet,
    layout.categoryCol,
    layout.headerRow + 1,
    Math.max(layout.lastRow, layout.headerRow + 15),
    ['Tiền sân', 'Tiền mua cầu']
  );

  for (var k = 0; k < items.length; k++) {
    if (items[k].category && categoryOptions.indexOf(items[k].category) === -1) {
      categoryOptions.push(items[k].category);
    }
  }

  layout.lastDataRow = lastDataRow;

  return {
    layout: layout,
    items: items,
    categoryOptions: categoryOptions,
  };
}

function handleAddExpense_(payload) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = requireSheet_(ss, ['tien chi'], 'Tiền chi');
  var parsed = readExpenseSheet_(sheet);
  var layout = parsed.layout;

  var dateStr = String(payload.date || '').trim();
  var dateObj = parseDdMmYyyy_(dateStr);
  if (!dateObj) {
    throw new Error('Định dạng ngày không hợp lệ (cần dd/MM/yyyy): ' + dateStr);
  }
  var note = String(payload.note || '').trim();
  var category = String(payload.category || '').trim();
  var amount = Number(payload.amount);
  if (isNaN(amount) || amount < 0) {
    throw new Error('Số tiền không hợp lệ.');
  }

  var targetRow = layout.lastDataRow + 1;
  copyRowFormatAndValidation_(sheet, layout, targetRow);

  sheet.getRange(targetRow, layout.dateCol).setValue(dateObj).setNumberFormat('dd/MM/yyyy');
  sheet.getRange(targetRow, layout.noteCol).setValue(note);
  sheet.getRange(targetRow, layout.categoryCol).setValue(category);
  sheet.getRange(targetRow, layout.amountCol).setValue(amount).setNumberFormat('#,##0');

  return { rowNumber: targetRow };
}

function handleUpdateExpense_(payload) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = requireSheet_(ss, ['tien chi'], 'Tiền chi');
  var layout = detectExpenseLayout_(sheet);
  var tz = ss.getSpreadsheetTimeZone();

  var rowNumber = Number(payload.rowNumber);
  if (!rowNumber || rowNumber <= layout.headerRow) {
    throw new Error('Số dòng không hợp lệ.');
  }

  verifyTableRowMatch_(sheet, layout, rowNumber, payload.expected, tz);

  var data = payload.data || {};
  var dateObj = parseDdMmYyyy_(String(data.date || '').trim());
  if (!dateObj) {
    throw new Error('Định dạng ngày không hợp lệ (cần dd/MM/yyyy).');
  }
  var amount = Number(data.amount);
  if (isNaN(amount) || amount < 0) {
    throw new Error('Số tiền không hợp lệ.');
  }

  sheet.getRange(rowNumber, layout.dateCol).setValue(dateObj).setNumberFormat('dd/MM/yyyy');
  sheet.getRange(rowNumber, layout.noteCol).setValue(String(data.note || '').trim());
  sheet.getRange(rowNumber, layout.categoryCol).setValue(String(data.category || '').trim());
  sheet.getRange(rowNumber, layout.amountCol).setValue(amount).setNumberFormat('#,##0');

  return { rowNumber: rowNumber };
}

function handleDeleteExpense_(payload) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = requireSheet_(ss, ['tien chi'], 'Tiền chi');
  var layout = detectExpenseLayout_(sheet);
  var tz = ss.getSpreadsheetTimeZone();

  var rowNumber = Number(payload.rowNumber);
  if (!rowNumber || rowNumber <= layout.headerRow) {
    throw new Error('Số dòng không hợp lệ.');
  }

  verifyTableRowMatch_(sheet, layout, rowNumber, payload.expected, tz);

  // AN TOÀN: Chỉ xoá đúng vùng cột của bảng, KHÔNG ảnh hưởng ô Tổng chi và ảnh QR bên phải
  sheet
    .getRange(rowNumber, layout.tableStartCol, 1, layout.tableWidth)
    .deleteCells(SpreadsheetApp.Dimension.ROWS);

  return { deletedRow: rowNumber };
}

// ============================================================================
// CÁC HÀM TIỆN ÍCH (HELPERS)
// ============================================================================

function verifyToken_(incomingToken) {
  var expectedToken =
    PropertiesService.getScriptProperties().getProperty('API_TOKEN') || DEFAULT_API_TOKEN;
  if (!expectedToken) return;
  if (String(incomingToken || '').trim() !== String(expectedToken).trim()) {
    throw new Error('Unauthorized: Mã bảo mật API_TOKEN không chính xác.');
  }
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function normalizeText_(str) {
  if (str === null || typeof str === 'undefined') return '';
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function findSheetByNormalizedName_(ss, candidates) {
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    var norm = normalizeText_(sheets[i].getName());
    for (var j = 0; j < candidates.length; j++) {
      if (norm === candidates[j]) {
        return sheets[i];
      }
    }
  }
  // Fallback khớp chứa chuỗi nếu tên tab có khoảng trắng thừa hoặc ký tự phụ
  for (var k = 0; k < sheets.length; k++) {
    var norm2 = normalizeText_(sheets[k].getName());
    for (var l = 0; l < candidates.length; l++) {
      if (norm2.indexOf(candidates[l]) !== -1) {
        return sheets[k];
      }
    }
  }
  return null;
}

function requireSheet_(ss, candidates, displayName) {
  var sheet = findSheetByNormalizedName_(ss, candidates);
  if (!sheet) {
    throw new Error('Không tìm thấy tab "' + displayName + '" trong Google Sheet.');
  }
  return sheet;
}

function parseMonthHeader_(norm) {
  var match = norm.match(/^t0?([1-9]|1[0-2])$/);
  if (match) return parseInt(match[1], 10);
  var match2 = norm.match(/^thang\s*0?([1-9]|1[0-2])$/);
  if (match2) return parseInt(match2[1], 10);
  return -1;
}

function isOtherFundSource_(normName) {
  return (
    normName.indexOf('pass san') !== -1 ||
    normName.indexOf('tro cap') !== -1 ||
    normName.indexOf('ho tro') !== -1
  );
}

function matchSummaryLabel_(norm) {
  if (norm === 'tong chi 2025' || norm.indexOf('tong chi 2025') === 0) return 'expense2025';
  if (norm === 'tong 2025' || (norm.indexOf('tong 2025') === 0 && norm.indexOf('chi') === -1)) {
    return 'total2025';
  }
  if (norm === 'tong dong 2026' || norm.indexOf('tong dong 2026') === 0) return 'totalFund2026';
  if (norm === 'tong vang lai' || norm.indexOf('tong vang lai') === 0) return 'totalDropIn';
  if (norm === 'tong con lai' || norm.indexOf('tong con lai') === 0) return 'balance';
  if (norm === 'tong chi' || (norm.indexOf('tong chi') === 0 && norm.indexOf('2025') === -1)) {
    return 'totalExpense';
  }
  return null;
}

function findNumericToRight_(rowValues, rowDisplay, startColIndex) {
  for (var c = startColIndex; c < rowValues.length; c++) {
    var num = parseNullableNumber_(rowValues[c], String(rowDisplay[c] || '').trim());
    if (num !== null) return num;
  }
  return null;
}

function parseNullableNumber_(rawVal, displayVal) {
  if (typeof rawVal === 'number' && !isNaN(rawVal)) {
    return rawVal;
  }
  var text = String(displayVal || rawVal || '').trim();
  if (!text) return null;
  // Loại bỏ ký tự phân cách nghìn (dấu chấm hoặc dấu phẩy) và chữ đ/vnd
  var cleaned = text.replace(/[đĐ\s]/g, '').replace(/vnd/gi, '');
  // Hỗ trợ kiểu Việt Nam: 2.080.000 hoặc 2,080,000
  if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '');
  } else if (/^-?\d{1,3}(,\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/,/g, '');
  } else {
    cleaned = cleaned.replace(/[.,](?=\d{3}(\D|$))/g, '');
  }
  var parsed = Number(cleaned);
  return isNaN(parsed) ? null : parsed;
}

function formatDateValue_(rawVal, dispVal, tz) {
  if (rawVal instanceof Date && !isNaN(rawVal.getTime())) {
    return Utilities.formatDate(rawVal, tz, 'dd/MM/yyyy');
  }
  var text = String(dispVal || rawVal || '').trim();
  var m = text.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) {
    return (
      ('0' + m[1]).slice(-2) +
      '/' +
      ('0' + m[2]).slice(-2) +
      '/' +
      m[3]
    );
  }
  return text;
}

function parseDdMmYyyy_(dateStr) {
  var m = String(dateStr || '').trim().match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (!m) return null;
  var day = parseInt(m[1], 10);
  var month = parseInt(m[2], 10);
  var year = parseInt(m[3], 10);
  var d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return null;
  }
  return d;
}

function readDropdownOptions_(sheet, col, startRow, endRow, fallback) {
  var options = [];
  var seen = {};
  var count = Math.max(1, endRow - startRow + 1);
  var validations = sheet.getRange(startRow, col, count, 1).getDataValidations();

  for (var i = 0; i < validations.length; i++) {
    var rule = validations[i][0];
    if (!rule) continue;
    var type = rule.getCriteriaType();
    var values = rule.getCriteriaValues();

    if (type === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST && values && values[0]) {
      var list = values[0];
      for (var j = 0; j < list.length; j++) {
        var item = String(list[j] || '').trim();
        if (item && !seen[item]) {
          seen[item] = true;
          options.push(item);
        }
      }
      if (options.length > 0) break;
    } else if (type === SpreadsheetApp.DataValidationCriteria.VALUE_IN_RANGE && values && values[0]) {
      var rangeVals = values[0].getDisplayValues();
      for (var r = 0; r < rangeVals.length; r++) {
        for (var c = 0; c < rangeVals[r].length; c++) {
          var cellText = String(rangeVals[r][c] || '').trim();
          if (cellText && !seen[cellText]) {
            seen[cellText] = true;
            options.push(cellText);
          }
        }
      }
      if (options.length > 0) break;
    }
  }

  return options.length > 0 ? options : fallback.slice();
}

function copyRowFormatAndValidation_(sheet, layout, targetRow) {
  var sourceRow = targetRow - 1;
  if (sourceRow <= layout.headerRow) return;
  var srcRange = sheet.getRange(sourceRow, layout.tableStartCol, 1, layout.tableWidth);
  var dstRange = sheet.getRange(targetRow, layout.tableStartCol, 1, layout.tableWidth);
  srcRange.copyTo(dstRange, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  srcRange.copyTo(dstRange, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
}

function verifyTableRowMatch_(sheet, layout, rowNumber, expected, tz) {
  if (!expected) return;

  var actualDateVal = sheet.getRange(rowNumber, layout.dateCol).getValue();
  var actualDateDisp = sheet.getRange(rowNumber, layout.dateCol).getDisplayValue();
  var actualDate = formatDateValue_(actualDateVal, actualDateDisp, tz);

  var actualAmountVal = sheet.getRange(rowNumber, layout.amountCol).getValue();
  var actualAmountDisp = sheet.getRange(rowNumber, layout.amountCol).getDisplayValue();
  var actualAmount = parseNullableNumber_(actualAmountVal, actualAmountDisp);
  if (actualAmount === null) actualAmount = 0;

  var expectedDate = String(expected.date || '').trim();
  var expectedAmount = Number(expected.amount);

  if (
    (expectedDate && actualDate !== expectedDate) ||
    (!isNaN(expectedAmount) && Math.abs(actualAmount - expectedAmount) > 0.01)
  ) {
    throw new Error(
      'Dòng ' +
        rowNumber +
        ' trên Google Sheet đã bị thay đổi bởi người khác (hiện tại: ' +
        actualDate +
        ' - ' +
        actualAmount +
        'đ). Vui lòng bấm Làm mới trước khi thao tác lại.'
    );
  }
}
