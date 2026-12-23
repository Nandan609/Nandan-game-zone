// category|difficulty(1-3)|question|right|wrong|wrong|wrong
const CATS = { movie:"Movie Mania", actor:"Actors & Stars", director:"Directors", music:"Music & Songs", scene:"Dialogues & Scenes", classic:"Classic Tollywood", modern:"Modern Tollywood", bts:"Behind the Scenes" };
const RAW = `
movie|1|In which film is a murdered man reborn as a housefly to take revenge?|Eega|Magadheera|Anji|Yamadonga
movie|1|Which film introduces Shivudu, who climbs a giant waterfall?|Baahubali: The Beginning|Magadheera|Chatrapathi|Varsham
movie|2|Allu Arjun plays a red sandalwood smuggler in which film?|Pushpa: The Rise|Sarrainodu|Julayi|Race Gurram
movie|2|In which film does Mahesh Babu play a wealthy heir who adopts a village?|Srimanthudu|Dookudu|Businessman|Aagadu
movie|3|Which Balakrishna film revolves around a time machine?|Aditya 369|Bhairava Dweepam|Top Hero|Simha
movie|3|In which K. Viswanath film does Kamal Haasan play a gifted classical dancer?|Sagara Sangamam|Swathi Muthyam|Sankarabharanam|Swarna Kamalam
actor|1|Who played Bhallaladeva in the Baahubali films?|Rana Daggubati|Sudeep|Sonu Sood|Jagapathi Babu
actor|1|Which actor is popularly called "Megastar" in Telugu cinema?|Chiranjeevi|Venkatesh|Nagarjuna|Balakrishna
actor|2|Who played the title role in Arjun Reddy?|Vijay Deverakonda|Sharwanand|Naga Chaitanya|Nikhil
actor|2|Who played Chitti Babu in Rangasthalam?|Ram Charan|Jr NTR|Nani|Varun Tej
actor|3|Which was Chiranjeevi's first film to be released?|Pranam Khareedu|Punadhirallu|Khaidi|Mana Voori Pandavulu
actor|3|Which actor made his lead debut with Ashta Chamma?|Nani|Sharwanand|Raj Tarun|Sundeep Kishan
director|1|Who directed the Baahubali films?|S. S. Rajamouli|Puri Jagannadh|V. V. Vinayak|Koratala Siva
director|1|Who directed Pushpa: The Rise?|Sukumar|Boyapati Srinu|Harish Shankar|Trivikram Srinivas
director|2|Who directed Arjun Reddy?|Sandeep Reddy Vanga|Tharun Bhascker|Gowtam Tinnanuri|Parasuram
director|2|Who directed Ala Vaikunthapurramuloo?|Trivikram Srinivas|Anil Ravipudi|Sukumar|Maruthi
director|3|Who directed Mayabazar (1957)?|K. V. Reddy|B. N. Reddy|L. V. Prasad|B. Vittalacharya
director|3|Who directed C/o Kancharapalem?|Venkatesh Maha|Tharun Bhascker|Vivek Athreya|Sailesh Kolanu
music|1|Who composed the music for RRR?|M. M. Keeravani|Devi Sri Prasad|S. Thaman|Mickey J. Meyer
music|1|Who composed the music for Pushpa: The Rise?|Devi Sri Prasad|S. Thaman|Anirudh Ravichander|Mani Sharma
music|2|Who composed the music for Ala Vaikunthapurramuloo?|S. Thaman|Devi Sri Prasad|Gopi Sundar|Anup Rubens
music|2|Who wrote the lyrics of "Naatu Naatu"?|Chandrabose|Sirivennela Seetharama Sastry|Ramajogayya Sastry|Anantha Sriram
music|3|Who composed the music for Geethanjali (1989)?|Ilaiyaraaja|Raj-Koti|K. V. Mahadevan|Chakravarthy
music|3|Which duo sang the Telugu "Naatu Naatu"?|Rahul Sipligunj and Kaala Bhairava|Sid Sriram and Kaala Bhairava|Rahul Sipligunj and Anurag Kulkarni|Revanth and Sid Sriram
scene|1|Who kills Amarendra Baahubali?|Kattappa|Bhallaladeva|Bijjaladeva|Kumara Varma
scene|1|The "Thaggede Le" gesture comes from which film?|Pushpa: The Rise|KGF|Akhanda|Waltair Veerayya
scene|2|Mahesh Babu's famous line about never going back on a commitment is from which film?|Pokiri|Athadu|Okkadu|Khaleja
scene|2|Which film has a celebrated confrontation set at Kurnool's Konda Reddy Buruju?|Okkadu|Indra|Samarasimha Reddy|Aadi
scene|3|In Athadu, whose identity does Nandu take on?|Pardhu|Seenu|Bujji|Ajay
scene|3|In Magadheera's famous battle, how many warriors does Kala Bhairava set out to defeat?|100|50|500|1000
classic|1|NTR is especially remembered for playing which deity in Mayabazar?|Krishna|Shiva|Hanuman|Narada
classic|1|Who played the title role in Alluri Seetarama Raju (1974)?|Krishna|N. T. Rama Rao|Sobhan Babu|Krishnam Raju
classic|2|In which year was Mayabazar released?|1957|1947|1965|1972
classic|2|Who played Ghatotkacha in Mayabazar?|S. V. Ranga Rao|Relangi|Gummadi|Kanta Rao
classic|3|What was the first Telugu talkie?|Bhakta Prahlada|Mala Pilla|Raitu Bidda|Lava Kusa
classic|3|Who directed the first Telugu talkie?|H. M. Reddy|Raghupathi Venkaiah|C. Pullaiah|Y. V. Rao
modern|1|Which film's song "Naatu Naatu" won an Oscar?|RRR|Pushpa: The Rise|Salaar|Sye Raa
modern|1|In which film does Nani play a cricketer making a late comeback?|Jersey|Majnu|Gang Leader|Dasara
modern|2|Who directed Kalki 2898 AD?|Nag Ashwin|Prashanth Neel|Sujeeth|Om Raut
modern|2|Who starred opposite Nani in Hi Nanna?|Mrunal Thakur|Sai Pallavi|Keerthy Suresh|Sreeleela
modern|3|Who directed Balagam?|Venu Yeldandi|Srikanth Odela|Kalyan Shankar|Shouryuv
modern|3|Who directed HanuMan (2024)?|Prasanth Varma|Chandoo Mondeti|Vassishta|Karthik Dandu
bts|1|In which Oscar category did "Naatu Naatu" win?|Best Original Song|Best Original Score|Best Sound|Best International Feature
bts|1|Who founded Ramoji Film City?|Ramoji Rao|D. Ramanaidu|Allu Aravind|Dil Raju
bts|2|Who was the first Telugu actor to win the National Film Award for Best Actor?|Allu Arjun|Chiranjeevi|N. T. Rama Rao|Akkineni Nageswara Rao
bts|2|Who founded Annapurna Studios?|Akkineni Nageswara Rao|N. T. Rama Rao|Krishna|D. Ramanaidu
bts|3|Gabbar Singh is a remake of which Hindi film?|Dabangg|Singham|Wanted|Rowdy Rathore
bts|3|Which film's soundtrack won K. V. Mahadevan a National Award for music direction in 1980?|Sankarabharanam|Saptapadi|Seetakoka Chiluka|Meghasandesam
`;
const BANK = RAW.trim().split("\n").map((l, i) => { const [cat, d, q, ...a] = l.split("|"); return { id: "tfi" + String(i + 1).padStart(3, "0"), cat, d: +d, q, a }; });
module.exports = { CATS, BANK };
