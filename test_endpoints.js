async function run() {
  try {
    const res = await fetch("http://localhost:3000/api/analysis/kundli", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        birthDate: "1999-05-12",
        birthTime: "07:42",
        place: "Chandigarh, India"
      })
    });
    console.log("Kundli Status:", res.status);
    console.log("Kundli Body:", await res.json());

    const resQuotes = await fetch("http://localhost:3000/api/market/quotes?symbols=INFY,HDFCBANK");
    console.log("Quotes Status:", resQuotes.status);
    const quotesBody = await resQuotes.json();
    console.log("Quotes:", quotesBody.quotes?.map(q => q.symbol));

    const resFusion = await fetch("http://localhost:3000/api/analysis/fusion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        symbol: "INFY",
        profile: {
          birthDate: "1999-05-12",
          birthTime: "07:42",
          place: "Chandigarh, India"
        }
      })
    });
    console.log("Fusion Status:", resFusion.status);
    console.log("Fusion Body keys:", Object.keys(await resFusion.json()));
  } catch (err) {
    console.error(err);
  }
}
run();
