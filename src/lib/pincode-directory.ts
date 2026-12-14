export type PincodeEntry = {
  pincode: string;
  area: string;
};

export type CityEntry = {
  name: string;
  pincodes: PincodeEntry[];
};

export type StateEntry = {
  name: string;
  cities: CityEntry[];
};

export type CountryEntry = {
  name: string;
  states: StateEntry[];
};

export const LOCATION_DIRECTORY: CountryEntry[] = [
  {
    name: "India",
    states: [
      {
        name: "Telangana",
        cities: [
          {
            name: "Hyderabad",
            pincodes: [
              { pincode: "500001", area: "Abids / Nampally" },
              { pincode: "500002", area: "Nizamshahi Road" },
              { pincode: "500004", area: "Khairatabad" },
              { pincode: "500012", area: "Begum Bazar" },
              { pincode: "500016", area: "Begumpet / Ameerpet" },
              { pincode: "500018", area: "Sanathnagar / Erragadda" },
              { pincode: "500020", area: "Chikkadpally / RTC X Roads" },
              { pincode: "500022", area: "Amberpet" },
              { pincode: "500023", area: "Dabeerpura / Yakutpura" },
              { pincode: "500024", area: "Chanchalguda / Saidabad" },
              { pincode: "500028", area: "Mehdipatnam / Humayun Nagar" },
              { pincode: "500029", area: "Narayanguda / Himayatnagar" },
              { pincode: "500032", area: "Gachibowli / Nanakramguda" },
              { pincode: "500033", area: "Jubilee Hills" },
              { pincode: "500034", area: "Banjara Hills" },
              { pincode: "500036", area: "Malakpet / Dilsukhnagar" },
              { pincode: "500038", area: "SR Nagar / Madhura Nagar" },
              { pincode: "500045", area: "Yousufguda" },
              { pincode: "500049", area: "Miyapur" },
              { pincode: "500050", area: "Chandanagar" },
              { pincode: "500060", area: "Dilsukhnagar / Kothapet" },
              { pincode: "500072", area: "Kukatpally" },
              { pincode: "500081", area: "Madhapur / HITEC City" },
              { pincode: "500084", area: "Kondapur" },
              { pincode: "500089", area: "Manikonda" },
              { pincode: "500090", area: "Nizampet / Bachupally" },
              { pincode: "500096", area: "Chanchalguda East" },
            ],
          },
          {
            name: "Secunderabad",
            pincodes: [
              { pincode: "500003", area: "Secunderabad / Paradise" },
              { pincode: "500007", area: "Tarnaka" },
              { pincode: "500009", area: "Bowenpally / Karkhana" },
              { pincode: "500010", area: "Alwal / Bolarum" },
              { pincode: "500015", area: "Trimulgherry" },
              { pincode: "500017", area: "Mettuguda / Lalaguda" },
              { pincode: "500026", area: "Marredpally" },
              { pincode: "500040", area: "Moula Ali" },
              { pincode: "500062", area: "ECIL / Kapra" },
            ],
          },
          {
            name: "Warangal",
            pincodes: [
              { pincode: "506001", area: "Hanamkonda" },
              { pincode: "506002", area: "Warangal Fort / Station" },
              { pincode: "506004", area: "Kazipet" },
            ],
          },
        ],
      },
      {
        name: "Karnataka",
        cities: [
          {
            name: "Bengaluru",
            pincodes: [
              { pincode: "560001", area: "MG Road / Shivajinagar" },
              { pincode: "560008", area: "Ulsoor / Halasuru" },
              { pincode: "560011", area: "Jayanagar" },
              { pincode: "560025", area: "Richmond Town" },
              { pincode: "560034", area: "Koramangala" },
              { pincode: "560037", area: "Marathahalli" },
              { pincode: "560038", area: "Indiranagar" },
              { pincode: "560066", area: "Whitefield" },
              { pincode: "560076", area: "Bannerghatta Road" },
              { pincode: "560102", area: "HSR Layout" },
              { pincode: "560103", area: "Bellandur" },
            ],
          },
        ],
      },
      {
        name: "Maharashtra",
        cities: [
          {
            name: "Mumbai",
            pincodes: [
              { pincode: "400001", area: "Fort / Colaba" },
              { pincode: "400013", area: "Lower Parel" },
              { pincode: "400016", area: "Mahim" },
              { pincode: "400050", area: "Bandra West" },
              { pincode: "400051", area: "Bandra East / BKC" },
              { pincode: "400053", area: "Andheri West" },
              { pincode: "400059", area: "Andheri East" },
              { pincode: "400076", area: "Powai" },
            ],
          },
          {
            name: "Pune",
            pincodes: [
              { pincode: "411001", area: "Camp / MG Road" },
              { pincode: "411004", area: "Deccan Gymkhana" },
              { pincode: "411006", area: "Koregaon Park" },
              { pincode: "411014", area: "Viman Nagar" },
              { pincode: "411038", area: "Kothrud" },
              { pincode: "411045", area: "Baner" },
              { pincode: "411057", area: "Hinjewadi" },
            ],
          },
        ],
      },
      {
        name: "Delhi NCR",
        cities: [
          {
            name: "New Delhi",
            pincodes: [
              { pincode: "110001", area: "Connaught Place" },
              { pincode: "110016", area: "Hauz Khas" },
              { pincode: "110017", area: "Malviya Nagar / Saket" },
              { pincode: "110024", area: "Lajpat Nagar" },
              { pincode: "110048", area: "Greater Kailash" },
              { pincode: "110057", area: "Vasant Vihar" },
            ],
          },
          {
            name: "Gurugram",
            pincodes: [
              { pincode: "122001", area: "Gurugram Sector 14" },
              { pincode: "122002", area: "DLF Phase 1–3" },
              { pincode: "122009", area: "DLF Phase 4–5" },
              { pincode: "122018", area: "Sohna Road" },
            ],
          },
        ],
      },
      {
        name: "Tamil Nadu",
        cities: [
          {
            name: "Chennai",
            pincodes: [
              { pincode: "600001", area: "Parrys / George Town" },
              { pincode: "600006", area: "Greams Road" },
              { pincode: "600017", area: "T. Nagar" },
              { pincode: "600020", area: "Adyar" },
              { pincode: "600040", area: "Anna Nagar" },
              { pincode: "600042", area: "Velachery" },
            ],
          },
        ],
      },
      {
        name: "Andhra Pradesh",
        cities: [
          {
            name: "Vijayawada",
            pincodes: [
              { pincode: "520001", area: "One Town" },
              { pincode: "520008", area: "Benz Circle" },
              { pincode: "520010", area: "Moghalrajpuram" },
            ],
          },
          {
            name: "Visakhapatnam",
            pincodes: [
              { pincode: "530001", area: "Town Kotha Road" },
              { pincode: "530003", area: "MVP Colony" },
              { pincode: "530016", area: "Dwaraka Nagar" },
            ],
          },
        ],
      },
    ],
  },
];
