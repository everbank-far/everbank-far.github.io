/* Protiviti India holiday calendar 2026 — read from "Holiday 2026 Calendar.v4.pdf".
   Every employee is entitled to 11 public holidays in total: the fixed list for
   their office location plus optional holidays to make up the difference.
   Locations are data, not code — add a new office by adding its name to LOCATIONS
   and its column in each holiday's `loc` array. */
window.__HOLIDAYS_2026 = {
  year: 2026,
  entitlement: 11,
  locations: [
    "Mumbai", "Gurgaon", "Bangalore", "Kolkata", "Noida",
    "Hyderabad", "Chennai", "Coimbatore", "Bhubaneshwar", "Ahmedabad"
  ],
  fixed: [
    { d: "2026-01-01", name: "New Year", loc: ["Mumbai", "Gurgaon", "Bangalore", "Kolkata", "Noida", "Hyderabad", "Chennai", "Coimbatore", "Bhubaneshwar", "Ahmedabad"] },
    { d: "2026-01-14", name: "Makar Sankranthi", loc: ["Bangalore", "Hyderabad", "Ahmedabad"] },
    { d: "2026-01-15", name: "Pongal", loc: ["Chennai", "Coimbatore"] },
    { d: "2026-01-23", name: "Netaji Subhash Chandra Bose's birthday / Saraswati Puja", loc: ["Kolkata"] },
    { d: "2026-01-26", name: "Republic Day", loc: ["Mumbai", "Gurgaon", "Bangalore", "Kolkata", "Noida", "Hyderabad", "Chennai", "Coimbatore", "Bhubaneshwar", "Ahmedabad"] },
    { d: "2026-03-03", name: "Holi", loc: ["Mumbai"] },
    { d: "2026-03-04", name: "Holi", loc: ["Gurgaon", "Kolkata", "Noida", "Bhubaneshwar", "Ahmedabad"] },
    { d: "2026-03-19", name: "Ugadi Festival", loc: ["Hyderabad"] },
    { d: "2026-04-03", name: "Good Friday", loc: ["Gurgaon", "Noida"] },
    { d: "2026-04-14", name: "Dr. B.R. Ambedkar Jayanthi / Tamil New Year", loc: ["Chennai", "Coimbatore"] },
    { d: "2026-04-15", name: "Bengali New Year's Day", loc: ["Kolkata"] },
    { d: "2026-05-01", name: "May Day / Maharashtra Day / Buddha Purnima", loc: ["Mumbai", "Bangalore", "Hyderabad", "Chennai", "Coimbatore", "Bhubaneshwar"] },
    { d: "2026-05-28", name: "Id-Ud-Zoha (Bakrid)", loc: ["Mumbai", "Bangalore"] },
    { d: "2026-06-02", name: "Telangana Formation Day", loc: ["Hyderabad"] },
    { d: "2026-07-16", name: "Rathyatra", loc: ["Bhubaneshwar"] },
    { d: "2026-08-28", name: "Raksha Bandhan", loc: ["Gurgaon", "Noida"] },
    { d: "2026-09-04", name: "Gokulashtami / Janmashtami (Vaishnava)", loc: ["Ahmedabad"] },
    { d: "2026-09-14", name: "Ganesh Chaturthi / Vinayaka Chaturthi", loc: ["Mumbai", "Gurgaon", "Bangalore", "Hyderabad", "Chennai", "Coimbatore", "Bhubaneshwar"] },
    { d: "2026-10-02", name: "Gandhi Jayanthi", loc: ["Mumbai", "Gurgaon", "Bangalore", "Kolkata", "Noida", "Hyderabad", "Chennai", "Coimbatore", "Bhubaneshwar", "Ahmedabad"] },
    { d: "2026-10-19", name: "Maha Ashthami / Ayudha Puja", loc: ["Kolkata", "Chennai", "Coimbatore", "Bhubaneshwar"] },
    { d: "2026-10-20", name: "Maha Nabami / Dussehra", loc: ["Mumbai", "Gurgaon", "Kolkata", "Noida", "Hyderabad", "Bhubaneshwar", "Ahmedabad"] },
    { d: "2026-10-21", name: "Dasami / Vijay Dashami", loc: ["Bangalore", "Kolkata"] },
    { d: "2026-11-09", name: "Govardhan Puja / Gujarat New Year / Diwali", loc: ["Gurgaon", "Bangalore", "Noida", "Ahmedabad"] },
    { d: "2026-11-24", name: "Guru Nanak's Birthday / Kartiki Purnima", loc: ["Noida"] },
    { d: "2026-12-25", name: "Christmas", loc: ["Mumbai", "Gurgaon", "Bangalore", "Kolkata", "Noida", "Hyderabad", "Chennai", "Coimbatore", "Bhubaneshwar", "Ahmedabad"] }
  ],
  /* Anyone may take these instead, whatever their location, using the Optional
     Holiday code on the timesheet. Supervisor and HR SPOC to be informed. */
  optional: [
    { d: "2026-01-14", name: "Makar Sankranthi" },
    { d: "2026-01-15", name: "Pongal" },
    { d: "2026-01-16", name: "Mattu Pongal / Tiruvalluvar Day" },
    { d: "2026-01-23", name: "Netaji Subhash Chandra Bose's birthday / Saraswati Puja" },
    { d: "2026-03-03", name: "Doljatra" },
    { d: "2026-03-04", name: "Holi" },
    { d: "2026-03-19", name: "Telugu New Year's Day / Ugadi Festival" },
    { d: "2026-03-31", name: "Mahavir Jayanti" },
    { d: "2026-04-03", name: "Good Friday" },
    { d: "2026-04-14", name: "Dr. B.R. Ambedkar Jayanthi / Tamil New Year" },
    { d: "2026-04-15", name: "Bengali New Year's Day" },
    { d: "2026-04-20", name: "Basava Jayanthi, Akshaya Tritiya" },
    { d: "2026-05-01", name: "May Day / Maharashtra Day / Buddha Purnima" },
    { d: "2026-05-28", name: "Bakrid (Idul Azha)" },
    { d: "2026-06-26", name: "Muharram" },
    { d: "2026-08-26", name: "Milad-un-Nabi / Id-e-Milad / Thiru Onam" },
    { d: "2026-08-28", name: "Raksha Bandhan" },
    { d: "2026-09-04", name: "Gokulashtami / Janmashtami (Vaishnava)" },
    { d: "2026-09-14", name: "Ganesh Chaturthi / Vinayaka Chaturthi" },
    { d: "2026-10-19", name: "Maha Ashthami / Ayudha pooja" },
    { d: "2026-10-20", name: "Maha Nabami / Dussehra" },
    { d: "2026-10-21", name: "Dasami / Vijay Dashami" },
    { d: "2026-11-06", name: "Dhanteras" },
    { d: "2026-11-09", name: "Govardhan Puja / Gujarat New Year" },
    { d: "2026-11-11", name: "Bhatridwitiya / Bhai dooj" },
    { d: "2026-11-24", name: "Guru Nanak's Birthday / Kartiki Purnima" },
    { d: "2026-11-27", name: "Kanakadasa Jayanthi" },
    { d: "", name: "Your birthday or marriage anniversary" }
  ],
  /* Fell on a Saturday or Sunday in 2026 — no office off given. */
  onWeekends: [
    { d: "2026-02-15", name: "Mahashivratri", day: "Sunday" },
    { d: "2026-03-21", name: "Ramzan / Id-Ul-Fitr", day: "Saturday" },
    { d: "2026-08-15", name: "Independence Day / Parsi New Year's Day", day: "Saturday" },
    { d: "2026-11-01", name: "Kannada Rajyothsava", day: "Sunday" },
    { d: "2026-11-08", name: "Diwali / Kali Puja / Deepawali", day: "Sunday" },
    { d: "2026-11-15", name: "Chatt Puja", day: "Sunday" }
  ]
};
