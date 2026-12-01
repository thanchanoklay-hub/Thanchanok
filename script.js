/* ==========================================================================
   Body Scent — script.js (ใช้ร่วมกันทุกหน้า)
   - product.html : โหลดสินค้า + กรองตาม mood
   - order.html   : เติมฟอร์มจาก URL + ส่งออเดอร์ไป Apps Script
   - admin.html   : อ่านออเดอร์จาก Google Sheets (CSV) มาแสดงเป็นตาราง
   ตรวจว่าอยู่หน้าไหนจาก element ที่มีในหน้านั้น จึงไม่ต้องแยกไฟล์
   ========================================================================== */

(function () {
  "use strict";

  /* ---------- ค่าตั้งต้น ---------- */
  var PRODUCTS_URL = "products.json";
  var ORDER_ENDPOINT =
    "https://script.google.com/macros/s/AKfycbwy1QyB4XQ4xd79Iraq__ZTwEB3zSNjoDHKRSG_i5KDVB2z9wPiqcHXak8k7gmR_STd/exec";
  var ORDERS_CSV_URL =
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vSk9Clkgd9PyYjSnh7OYyvKD3yWcam2oDjz_w3APHqhedFgpjCd620CbqvtDQJNERsplEZccV8ggHZ4/pub?gid=0&single=true&output=csv";

  var MOODS = [
    { key: "all", label: "ทั้งหมด" },
    { key: "fresh", label: "Fresh" },
    { key: "sweet", label: "Sweet" },
    { key: "confident", label: "Confident" },
    { key: "romance", label: "Romance" }
  ];

  var TYPE_LABEL = { spray: "สเปรย์ฉีดตัว", rollon: "โรลออน" };

  /* ---------- ตัวช่วยทั่วไป ---------- */
  function $(selector) {
    return document.querySelector(selector);
  }

  // สร้าง element แบบปลอดภัย (ใช้ textContent เสมอ ป้องกัน XSS)
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function formatPrice(n) {
    return Number(n).toLocaleString("th-TH");
  }

  function isValidMood(key) {
    return MOODS.some(function (m) {
      return m.key === key;
    });
  }

  /* ======================================================================
     1) หน้า product.html
     ====================================================================== */
  function initProductPage() {
    var filterBar = $("#filter-bar");
    var list = $("#product-list");
    if (!filterBar || !list) return;

    var products = [];
    var currentMood = "all";

    // อ่าน ?mood=xxx
    var params = new URLSearchParams(window.location.search);
    var moodParam = (params.get("mood") || "").toLowerCase();
    if (isValidMood(moodParam)) currentMood = moodParam;

    function renderFilterBar() {
      filterBar.textContent = "";
      filterBar.classList.add("filter");

      MOODS.forEach(function (m) {
        var btn = el("button", "filter__btn");
        btn.type = "button";
        btn.dataset.mood = m.key;

        if (m.key !== "all") {
          // จุดสี mood เล็กๆ (สีมาจาก [data-mood] ใน style.css)
          var dot = el("span", "mood-dot");
          dot.setAttribute("data-mood", m.key);
          btn.appendChild(dot);
        }
        btn.appendChild(document.createTextNode(m.label));

        var active = m.key === currentMood;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");

        btn.addEventListener("click", function () {
          setMood(m.key);
        });
        filterBar.appendChild(btn);
      });
    }

    function buildOrderUrl(p) {
      var itemName = p.size ? p.name + " " + p.size : p.name;
      return (
        "order.html?item=" +
        encodeURIComponent(itemName) +
        "&price=" +
        encodeURIComponent(p.price)
      );
    }

    function buildCard(p) {
      var card = el("article", "product-card");
      card.setAttribute("data-mood", p.mood);

      // รูป
      var media = el("div", "product-card__media");
      var img = document.createElement("img");
      img.src = p.image;
      img.alt = p.name;
      img.loading = "lazy";
      img.addEventListener("error", function () {
        img.style.display = "none"; // ถ้ารูปหาย ให้เหลือพื้นครีมของกรอบรูป
      });
      media.appendChild(img);
      card.appendChild(media);

      // เนื้อหา
      var body = el("div", "product-card__body");

      var title = el("h3", "product-card__title");
      var dot = el("span", "mood-dot");
      title.appendChild(dot);
      title.appendChild(document.createTextNode(p.name));
      body.appendChild(title);

      var metaParts = [];
      if (p.size) metaParts.push(p.size);
      else if (TYPE_LABEL[p.type]) metaParts.push(TYPE_LABEL[p.type]);
      body.appendChild(el("p", "product-card__meta", metaParts.join(" ")));

      if (p.description) {
        body.appendChild(el("p", "product-card__desc", p.description));
      } else {
        body.appendChild(el("p", "product-card__desc", ""));
      }

      // ราคา + ปุ่มสั่งซื้อ
      var footer = el("div", "product-card__footer");
      var price = el("span", "price", formatPrice(p.price));
      price.appendChild(el("small", "", "บาท"));
      footer.appendChild(price);

      var buy = el("a", "btn btn--small", "สั่งซื้อ");
      buy.href = buildOrderUrl(p);
      footer.appendChild(buy);

      body.appendChild(footer);
      card.appendChild(body);
      return card;
    }

    function renderProducts() {
      list.textContent = "";
      var visible = products.filter(function (p) {
        return currentMood === "all" || p.mood === currentMood;
      });

      if (!visible.length) {
        list.appendChild(el("p", "text-muted", "ไม่พบสินค้าในหมวดนี้"));
        return;
      }
      visible.forEach(function (p) {
        list.appendChild(buildCard(p));
      });
    }

    function setMood(key) {
      currentMood = key;
      renderFilterBar();
      renderProducts();

      // อัปเดต URL ให้แชร์ลิงก์ที่กรองแล้วได้ (ถ้าเบราว์เซอร์อนุญาต)
      try {
        var url = new URL(window.location.href);
        if (key === "all") url.searchParams.delete("mood");
        else url.searchParams.set("mood", key);
        window.history.replaceState(null, "", url);
      } catch (e) {
        /* ไม่เป็นไร: ข้ามการอัปเดต URL */
      }
    }

    renderFilterBar();
    list.appendChild(el("p", "text-muted", "กำลังโหลดสินค้า..."));

    fetch(PRODUCTS_URL)
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        products = Array.isArray(data) ? data : [];
        renderProducts();
      })
      .catch(function (error) {
        console.error(error);
        list.textContent = "";
        list.appendChild(
          el(
            "p",
            "text-muted",
            "โหลดรายการสินค้าไม่สำเร็จ กรุณารีเฟรชหน้าอีกครั้ง"
          )
        );
      });
  }

  /* ======================================================================
     2) หน้า order.html
     ====================================================================== */
  function initOrderPage() {
    var form = $("#orderForm");
    if (!form) return;

    var itemsInput = $("#items");
    var totalInput = $("#total");

    // เติมค่าจาก URL ทันทีที่โหลดหน้า (ทั้ง items และ total)
    var params = new URLSearchParams(window.location.search);
    var item = params.get("item");
    var price = params.get("price");

    if (itemsInput && item) itemsInput.value = item;
    if (totalInput && price) totalInput.value = price;

    function valueOf(id) {
      var node = document.getElementById(id);
      return node ? node.value.trim() : "";
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();

      if (typeof form.reportValidity === "function" && !form.reportValidity()) {
        return;
      }

      var payload = {
        customerName: valueOf("customerName"),
        contact: valueOf("contact"),
        items: valueOf("items"),
        total: valueOf("total"),
        note: valueOf("note")
      };

      // กันกดซ้ำระหว่างรอส่ง
      var submitBtn = form.querySelector('[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;

      fetch(ORDER_ENDPOINT, {
        method: "POST",
        body: JSON.stringify(payload)
      })
        .then(function () {
          window.location.href = "thankyou.html";
        })
        .catch(function (error) {
          console.error(error);
          alert("เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง");
          if (submitBtn) submitBtn.disabled = false;
        });
    });
  }

  /* ======================================================================
     3) หน้า admin.html
     ====================================================================== */

  // parse CSV เอง: รองรับ "ข้อความในเครื่องหมายคำพูด", comma ในช่อง,
  // "" แทนเครื่องหมายคำพูด, และขึ้นบรรทัดใหม่ในช่อง (เช่น หมายเหตุหลายบรรทัด)
  function parseCSV(text) {
    var rows = [];
    var row = [];
    var field = "";
    var inQuotes = false;
    var i = 0;

    // ตัด BOM ถ้ามี
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);

    while (i < text.length) {
      var ch = text[i];

      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i += 2;
            continue;
          }
          inQuotes = false;
          i++;
          continue;
        }
        field += ch;
        i++;
        continue;
      }

      if (ch === '"') {
        inQuotes = true;
        i++;
      } else if (ch === ",") {
        row.push(field);
        field = "";
        i++;
      } else if (ch === "\r" || ch === "\n") {
        row.push(field);
        field = "";
        rows.push(row);
        row = [];
        if (ch === "\r" && text[i + 1] === "\n") i++;
        i++;
      } else {
        field += ch;
        i++;
      }
    }

    // แถวสุดท้ายที่ไม่มีขึ้นบรรทัดใหม่ปิดท้าย
    if (field !== "" || row.length) {
      row.push(field);
      rows.push(row);
    }

    // ตัดแถวว่างทิ้ง
    return rows.filter(function (r) {
      return r.some(function (c) {
        return c.trim() !== "";
      });
    });
  }

  function initAdminPage() {
    var tbody = $("#ordersTable tbody");
    if (!tbody) return;

    var COLS = 6; // วันเวลา, ชื่อ, ติดต่อ, รายการ, ยอดรวม, หมายเหตุ

    function showMessage(text) {
      tbody.textContent = "";
      var tr = document.createElement("tr");
      var td = el("td", "text-muted", text);
      td.colSpan = COLS;
      tr.appendChild(td);
      tbody.appendChild(tr);
    }

    function renderOrders(rows) {
      tbody.textContent = "";

      rows.forEach(function (r) {
        var tr = document.createElement("tr");
        for (var c = 0; c < COLS; c++) {
          var value = r[c] !== undefined ? r[c] : "";
          var td = el("td", "", value);
          if (c === 4 && value !== "" && !isNaN(Number(value))) {
            td.textContent = formatPrice(value); // ยอดรวมใส่ comma
          }
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      });
    }

    showMessage("กำลังโหลดรายการสั่งซื้อ...");

    // ใส่ timestamp ท้าย URL กันเบราว์เซอร์แคชข้อมูลเก่า
    var url = ORDERS_CSV_URL + "&_=" + Date.now();

    fetch(url)
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.text();
      })
      .then(function (text) {
        var rows = parseCSV(text);
        rows.shift(); // ตัดแถวหัวตาราง

        if (!rows.length) {
          showMessage("ยังไม่มีรายการสั่งซื้อ");
          return;
        }

        // Sheet ต่อแถวใหม่ไว้ท้ายสุดเสมอ → กลับลำดับให้ล่าสุดขึ้นก่อน
        rows.reverse();
        renderOrders(rows);
      })
      .catch(function (error) {
        console.error(error);
        showMessage("โหลดข้อมูลไม่สำเร็จ กรุณารีเฟรชหน้าอีกครั้ง");
      });
  }

  /* ---------- เริ่มทำงานเมื่อ DOM พร้อม ---------- */
  function init() {
    initProductPage();
    initOrderPage();
    initAdminPage();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
