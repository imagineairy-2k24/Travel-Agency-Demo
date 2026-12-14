/**
 * Admin demo — PDF itinerary print model + render.
 * Depends on window.TAAdminStore. Preview and print share the same template.
 *
 * Public: window.TAAdminItineraryPrint
 */
(function (global) {
  "use strict";

  var AGENCY = {
    name: "Travel Agency",
    email: "hello@travelagency.example",
    tagline: "Illustrative itinerary · Demo only"
  };

  var DEFAULT_TERMS = {
    costIncludes: [
      "Accommodation as discussed for the itinerary outline",
      "Selected transfers listed in the day plan",
      "Planning support from Travel Agency (demo)"
    ],
    costExcludes: [
      "Flights and trains unless explicitly listed",
      "Meals not listed",
      "Entrance fees and personal expenses",
      "Anything not under Cost Includes"
    ],
    cancellation:
      "Illustrative demo cancellation outline only. Final terms would be confirmed in writing before any live booking. This document is not a contract.",
    dos: [
      "Carry valid government ID for all travellers",
      "Follow local guidance at viewpoints and religious sites",
      "Confirm departure transfer timing the evening before travel-out"
    ],
    donts: [
      "Do not treat this PDF as a live booking confirmation",
      "Do not expect last-minute changes as guaranteed",
      "Do not share personal documents beyond trip needs"
    ],
    travelGuidelines: [
      "Timings are approximate and weather-dependent",
      "Road and permit conditions may change without notice",
      "Keep copies of IDs and hotel details handy"
    ],
    additionalInfo:
      "Demo document for Travel Agency visualisation. Contact hello@travelagency.example for conceptual follow-up. No bank, GSTIN, or payment details are included."
  };

  function siteUrl(path) {
    return global.TA && typeof global.TA.url === "function"
      ? global.TA.url(path)
      : path;
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatDate(iso) {
    if (!iso) return "—";
    var d = String(iso).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return escapeHtml(iso);
    var parts = d.split("-");
    var months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec"
    ];
    return parts[2] + " " + months[Number(parts[1]) - 1] + " " + parts[0];
  }

  function formatDateRange(dates) {
    if (!dates) return "—";
    var start = dates.start ? formatDate(dates.start) : "";
    var end = dates.end ? formatDate(dates.end) : "";
    if (start && end) return start + " – " + end;
    return start || end || "—";
  }

  function travellerLabel(t) {
    if (!t) return "—";
    var a = Number(t.adults || 0);
    var c = Number(t.children || 0);
    var parts = [a + " adult" + (a === 1 ? "" : "s")];
    if (c) parts.push(c + " child" + (c === 1 ? "" : "ren"));
    return parts.join(", ");
  }

  function money(amount, currency) {
    var n = Number(amount || 0);
    var cur = currency || "INR";
    try {
      return (
        cur +
        " " +
        n.toLocaleString("en-IN", { maximumFractionDigits: 0 })
      );
    } catch (e) {
      return cur + " " + String(n);
    }
  }

  function param(name) {
    return new URLSearchParams(global.location.search).get(name);
  }

  function asList(value, fallback) {
    if (Array.isArray(value) && value.length) return value.slice();
    return Array.isArray(fallback) ? fallback.slice() : [];
  }

  function resolveImageSrc(src) {
    if (!src) return "";
    if (/^https?:\/\//i.test(src) || src.indexOf("//") === 0) return src;
    var path = src.charAt(0) === "/" ? src : "/" + src;
    return siteUrl(path);
  }

  /**
   * Hybrid C: trip-local pdfRates when present; else preferred quotation.
   */
  function resolveRates(trip, quote) {
    var pdfRates = trip && trip.pdfRates ? trip.pdfRates : null;
    var currency =
      (pdfRates && pdfRates.currency) ||
      (quote && quote.currency) ||
      "INR";
    var lineItems = null;
    var total = null;
    var source = "none";

    if (pdfRates && Array.isArray(pdfRates.lineItems) && pdfRates.lineItems.length) {
      lineItems = pdfRates.lineItems.map(function (li) {
        return {
          description: li.description || "",
          amount: Number(li.amount || 0)
        };
      });
      source = "trip";
      if (pdfRates.total != null && pdfRates.total !== "") {
        total = Number(pdfRates.total);
      }
    } else if (quote && Array.isArray(quote.lineItems) && quote.lineItems.length) {
      lineItems = quote.lineItems.map(function (li) {
        return {
          description: li.description || "",
          amount: Number(li.amount || 0)
        };
      });
      source = "quotation";
      if (quote.amount != null) total = Number(quote.amount);
    } else {
      lineItems = [];
    }

    if (total == null && lineItems.length) {
      total = lineItems.reduce(function (sum, li) {
        return sum + Number(li.amount || 0);
      }, 0);
    }

    return {
      currency: currency,
      lineItems: lineItems,
      total: total == null ? 0 : total,
      source: source,
      quoteNumber: quote ? quote.quoteNumber || "" : "",
      quoteStatus: quote ? quote.status || "" : ""
    };
  }

  function resolveTerms(trip, quote) {
    var t = (trip && trip.pdfTerms) || {};
    var includes = asList(t.costIncludes, null);
    var excludes = asList(t.costExcludes, null);
    if (!includes.length && quote && Array.isArray(quote.inclusions)) {
      includes = quote.inclusions.slice();
    }
    if (!excludes.length && quote && Array.isArray(quote.exclusions)) {
      excludes = quote.exclusions.slice();
    }
    if (!includes.length) includes = DEFAULT_TERMS.costIncludes.slice();
    if (!excludes.length) excludes = DEFAULT_TERMS.costExcludes.slice();

    return {
      costIncludes: includes,
      costExcludes: excludes,
      cancellation: t.cancellation || DEFAULT_TERMS.cancellation,
      dos: asList(t.dos, DEFAULT_TERMS.dos),
      donts: asList(t.donts, DEFAULT_TERMS.donts),
      travelGuidelines: asList(
        t.travelGuidelines,
        DEFAULT_TERMS.travelGuidelines
      ),
      additionalInfo: t.additionalInfo || DEFAULT_TERMS.additionalInfo
    };
  }

  function resolveVisuals(trip) {
    var v = (trip && trip.pdfVisuals) || {};
    var gallery = Array.isArray(v.gallery)
      ? v.gallery.filter(function (g) {
          return g && g.src;
        })
      : [];
    var recognition = Array.isArray(v.recognition)
      ? v.recognition.filter(function (g) {
          return g && g.src;
        })
      : [];
    return {
      gallery: gallery,
      recognition: recognition,
      hasPage3: gallery.length > 0 || recognition.length > 0
    };
  }

  function buildModel(tripId) {
    var Store = global.TAAdminStore;
    if (!Store) throw new Error("TAAdminStore required");
    var trip = Store.getTrip(tripId);
    if (!trip) return null;
    var customer = trip.customerId ? Store.getCustomer(trip.customerId) : null;
    var quote = Store.getPreferredQuotationForTrip(tripId);
    var rates = resolveRates(trip, quote);
    var terms = resolveTerms(trip, quote);
    var visuals = resolveVisuals(trip);
    var pkg = trip.pdfPackage || {};

    return {
      agency: AGENCY,
      trip: trip,
      customer: customer,
      quote: quote,
      package: {
        hotel: pkg.hotel || "—",
        meals: pkg.meals || "—",
        transport: pkg.transport || "—"
      },
      rates: rates,
      terms: terms,
      visuals: visuals
    };
  }

  function listHtml(items) {
    if (!items || !items.length) {
      return '<p class="print-muted">—</p>';
    }
    return (
      "<ul class=\"print-list\">" +
      items
        .map(function (item) {
          return "<li>" + escapeHtml(item) + "</li>";
        })
        .join("") +
      "</ul>"
    );
  }

  function itineraryHtml(days) {
    if (!days || !days.length) {
      return '<p class="print-muted">No itinerary days yet.</p>';
    }
    return days
      .map(function (day) {
        var acts = (day.activities || [])
          .map(function (a) {
            return (
              '<li class="print-activity">' +
              (a.time
                ? '<span class="print-activity__time">' +
                  escapeHtml(a.time) +
                  "</span> "
                : "") +
              "<strong>" +
              escapeHtml(a.title || "Activity") +
              "</strong>" +
              (a.description
                ? '<div class="print-activity__desc">' +
                  escapeHtml(a.description) +
                  "</div>"
                : "") +
              "</li>"
            );
          })
          .join("");
        return (
          '<article class="print-day">' +
          '<h3 class="print-day__title">Day ' +
          escapeHtml(String(day.day).padStart(2, "0")) +
          " · " +
          escapeHtml(day.title || "") +
          "</h3>" +
          (day.notes
            ? '<p class="print-day__notes">' + escapeHtml(day.notes) + "</p>"
            : "") +
          (acts
            ? '<ul class="print-activity-list">' + acts + "</ul>"
            : '<p class="print-muted">No activities listed.</p>') +
          "</article>"
        );
      })
      .join("");
  }

  function ratesTableHtml(rates) {
    var rows = (rates.lineItems || [])
      .map(function (li) {
        return (
          "<tr><td>" +
          escapeHtml(li.description) +
          '</td><td class="print-num">' +
          escapeHtml(money(li.amount, rates.currency)) +
          "</td></tr>"
        );
      })
      .join("");
    if (!rows) {
      rows =
        '<tr><td colspan="2" class="print-muted">No rate lines — add trip PDF rates or create a quotation.</td></tr>';
    }
    return (
      '<table class="print-table print-table--rates"><thead><tr><th>Description</th><th>Amount</th></tr></thead><tbody>' +
      rows +
      '</tbody><tfoot><tr><th>Total</th><td class="print-num">' +
      escapeHtml(money(rates.total, rates.currency)) +
      "</td></tr></tfoot></table>" +
      (rates.source === "quotation" && rates.quoteNumber
        ? '<p class="print-muted print-rate-source">Rates from quotation ' +
          escapeHtml(rates.quoteNumber) +
          (rates.quoteStatus ? " (" + escapeHtml(rates.quoteStatus) + ")" : "") +
          ".</p>"
        : rates.source === "trip"
          ? '<p class="print-muted print-rate-source">Rates from trip PDF fields.</p>'
          : "")
    );
  }

  function galleryHtml(items, heading) {
    if (!items || !items.length) return "";
    return (
      '<section class="print-section">' +
      "<h2>" +
      escapeHtml(heading) +
      "</h2>" +
      '<div class="print-gallery">' +
      items
        .map(function (g) {
          return (
            '<figure class="print-gallery__item">' +
            '<img src="' +
            escapeHtml(resolveImageSrc(g.src)) +
            '" alt="' +
            escapeHtml(g.caption || heading) +
            '" />' +
            (g.caption
              ? "<figcaption>" + escapeHtml(g.caption) + "</figcaption>"
              : "") +
            "</figure>"
          );
        })
        .join("") +
      "</div></section>"
    );
  }

  function renderDocument(model) {
    var trip = model.trip;
    var customer = model.customer;
    var email =
      (customer && customer.email) ||
      (trip.customerEmail) ||
      "—";
    var phone = (customer && customer.phone) || "—";

    var page1 =
      '<section class="print-page" data-print-page="1">' +
      '<header class="print-agency">' +
      '<div class="print-agency__brand">' +
      '<p class="print-agency__name">' +
      escapeHtml(model.agency.name) +
      "</p>" +
      '<p class="print-agency__tag">' +
      escapeHtml(model.agency.tagline) +
      "</p></div>" +
      '<div class="print-agency__contact">' +
      "<div>" +
      escapeHtml(model.agency.email) +
      "</div>" +
      "<div>Itinerary preview</div></div></header>" +
      '<h1 class="print-doc-title">' +
      escapeHtml(trip.destination || "Trip") +
      " — Itinerary</h1>" +
      '<table class="print-table print-table--meta"><tbody>' +
      "<tr><th>Guest</th><td>" +
      escapeHtml(trip.customerName || "—") +
      "</td><th>Email</th><td>" +
      escapeHtml(email) +
      "</td></tr>" +
      "<tr><th>Phone</th><td>" +
      escapeHtml(phone) +
      "</td><th>Travellers</th><td>" +
      escapeHtml(travellerLabel(trip.travellers)) +
      "</td></tr>" +
      "<tr><th>Travel dates</th><td>" +
      formatDateRange(trip.travelDates) +
      "</td><th>Status</th><td>" +
      escapeHtml(trip.status || "—") +
      "</td></tr>" +
      "<tr><th>Destination</th><td colspan=\"3\">" +
      escapeHtml(trip.destination || "—") +
      "</td></tr>" +
      "</tbody></table>" +
      '<section class="print-section"><h2>Day-wise itinerary</h2>' +
      itineraryHtml(trip.itinerary || []) +
      "</section>" +
      '<section class="print-section"><h2>Package</h2>' +
      '<dl class="print-dl">' +
      "<dt>Hotel</dt><dd>" +
      escapeHtml(model.package.hotel) +
      "</dd>" +
      "<dt>Meals</dt><dd>" +
      escapeHtml(model.package.meals) +
      "</dd>" +
      "<dt>Transport</dt><dd>" +
      escapeHtml(model.package.transport) +
      "</dd></dl></section>" +
      '<section class="print-section"><h2>Rate breakup</h2>' +
      ratesTableHtml(model.rates) +
      "</section>" +
      '<p class="print-disclaimer">Illustrative demo document — not a live booking, invoice, or tax receipt.</p>' +
      "</section>";

    var terms = model.terms;
    var page2 =
      '<section class="print-page" data-print-page="2">' +
      '<header class="print-agency print-agency--compact">' +
      '<p class="print-agency__name">' +
      escapeHtml(model.agency.name) +
      "</p>" +
      "<p>Terms &amp; guidelines</p></header>" +
      '<section class="print-section"><h2>Cost Includes</h2>' +
      listHtml(terms.costIncludes) +
      "</section>" +
      '<section class="print-section"><h2>Cost Excludes</h2>' +
      listHtml(terms.costExcludes) +
      "</section>" +
      '<section class="print-section"><h2>Cancellation</h2>' +
      "<p>" +
      escapeHtml(terms.cancellation) +
      "</p></section>" +
      '<div class="print-two-col">' +
      '<section class="print-section"><h2>Do&apos;s</h2>' +
      listHtml(terms.dos) +
      "</section>" +
      '<section class="print-section"><h2>Don&apos;ts</h2>' +
      listHtml(terms.donts) +
      "</section></div>" +
      '<section class="print-section"><h2>Travel Guidelines</h2>' +
      listHtml(terms.travelGuidelines) +
      "</section>" +
      '<section class="print-section"><h2>Additional Information</h2>' +
      "<p>" +
      escapeHtml(terms.additionalInfo) +
      "</p></section>" +
      "</section>";

    var page3 = "";
    if (model.visuals.hasPage3) {
      page3 =
        '<section class="print-page" data-print-page="3">' +
        '<header class="print-agency print-agency--compact">' +
        '<p class="print-agency__name">' +
        escapeHtml(model.agency.name) +
        "</p>" +
        "<p>Visuals</p></header>" +
        galleryHtml(model.visuals.gallery, "Destination gallery") +
        galleryHtml(model.visuals.recognition, "Agency recognition") +
        "</section>";
    }

    return (
      '<article class="print-document" id="print-document">' +
      page1 +
      page2 +
      page3 +
      "</article>"
    );
  }

  function mount(root, tripId) {
    var model = buildModel(tripId);
    if (!model) {
      root.innerHTML =
        '<p class="print-error">Trip not found. <a href="' +
        escapeHtml(siteUrl("/admin/trips.html")) +
        '">Back to trips</a></p>';
      return null;
    }
    root.innerHTML = renderDocument(model);
    document.title =
      (model.trip.destination || "Trip") + " — PDF Itinerary Preview";
    return model;
  }

  function init() {
    var Store = global.TAAdminStore;
    var root = document.getElementById("print-root");
    var toolbar = document.getElementById("print-toolbar");
    if (!Store || !root) return;

    var tripId = param("tripId") || param("id");
    Store.ensureLoaded()
      .then(function () {
        var model = mount(root, tripId);
        if (!model) return;

        var back = document.getElementById("print-back");
        if (back) {
          back.setAttribute(
            "href",
            siteUrl(
              "/admin/trips.html?id=" + encodeURIComponent(model.trip.id)
            )
          );
        }
        var printBtn = document.getElementById("print-download");
        if (printBtn) {
          printBtn.addEventListener("click", function () {
            global.print();
          });
        }
        if (toolbar) toolbar.hidden = false;
      })
      .catch(function (err) {
        root.innerHTML =
          '<p class="print-error">Could not load trip data. ' +
          escapeHtml(err && err.message ? err.message : String(err)) +
          "</p>";
      });
  }

  global.TAAdminItineraryPrint = {
    AGENCY: AGENCY,
    DEFAULT_TERMS: DEFAULT_TERMS,
    buildModel: buildModel,
    renderDocument: renderDocument,
    mount: mount,
    init: init
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(typeof window !== "undefined" ? window : this);
