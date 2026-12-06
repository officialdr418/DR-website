// riyaz

const canvas=document.getElementById("scaleCanvas");
const ctx=canvas.getContext("2d");
const pointer=document.getElementById("pointer");
const startBtn=document.getElementById("startBtn");
const stopBtn=document.getElementById("stopBtn");
const micStatus=document.getElementById("micStatus");
const zoom=document.getElementById("zoom");
const zoomVal=document.getElementById("zoomVal");
const system=document.getElementById("system");
const scaleSelect=document.getElementById("scaleSelect");
const keySelect=document.getElementById("keySelect");
const noteInfo=document.getElementById("noteInfo");
const analyticsDiv=document.getElementById("analytics");

const NOTE_NAMES=["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];
// Western Scales (10 most common)
const WESTERN = {
  "Chromatic": [0,1,2,3,4,5,6,7,8,9,10,11,12],
  "Major": [0,2,4,5,7,9,11],
  "Minor": [0,2,3,5,7,8,10],
  "Harmonic Minor": [0,2,3,5,7,8,11],
  "Melodic Minor": [0,2,3,5,7,9,11],
  "Dorian": [0,2,3,5,7,9,10],
  "Phrygian": [0,1,3,5,7,8,10],
  "Lydian": [0,2,4,6,7,9,11],
  "Mixolydian": [0,2,4,5,7,9,10],
  "Locrian": [0,1,3,5,6,8,10],
  "Pentatonic Major": [0,2,4,7,9]
};

// Hindustani Ragas (10 popular ones)
const HINDUSTANI = {
  "Bilawal": [0,2,4,5,7,9,11],
  "Kafi": [0,2,3,5,7,8,10],
  "Bhairav": [0,1,4,5,7,8,11],
  "Bhairavi": [0,1,3,5,7,8,10],
  "Khamaj": [0,2,4,5,7,9,10],
  "Asavari": [0,2,3,5,7,8,10],
  "Todi": [0,1,3,6,7,8,11],
  "Yaman": [0,2,4,6,7,9,11],
  "Marwa": [0,1,4,6,7,8,11],
  "Darbari": [0,2,3,5,7,8,11]
};

function populate(){
  const map=system.value==="western"?WESTERN:HINDUSTANI;
  scaleSelect.innerHTML="";
  Object.keys(map).forEach(k=>{
    const o=document.createElement("option");
    o.value=k;o.textContent=k;scaleSelect.appendChild(o);
  });
  keySelect.innerHTML="";
  NOTE_NAMES.forEach(n=>{
    const o=document.createElement("option");
    o.value=n;o.textContent=n;keySelect.appendChild(o);
  });
  scaleSelect.selectedIndex=0;
  keySelect.value="C";
}
populate();

function midiToFreq(m){return 440*Math.pow(2,(m-69)/12);}
function freqToMidi(f){return 69+12*Math.log2(f/440);}
function midiToNoteName(m){const name=NOTE_NAMES[Math.round(m)%12];const oct=Math.floor(m/12)-1;return name+oct;}

function drawScale(){
  const w=canvas.width=canvas.clientWidth;
  const h=canvas.height=canvas.clientHeight;
  ctx.clearRect(0,0,w,h);
  const range=parseInt(zoom.value);
  const center=60;
  const min=center-range/2;
  const max=center+range/2;
  const map=system.value==="western"?WESTERN:HINDUSTANI;
  const pattern=map[scaleSelect.value];
  const keyIndex=NOTE_NAMES.indexOf(keySelect.value);

  for(let m=Math.floor(min);m<=Math.ceil(max);m++){
    const rel=(m-keyIndex+12)%12;
    const inScale=pattern.includes(rel);
    const y=h-((m-min)/range)*h;
    ctx.beginPath();
    ctx.moveTo(10,y);
    ctx.lineTo(w-10,y);
    ctx.strokeStyle=inScale?"rgba(255, 255, 255, 1)":"rgba(255,255,255,0.05)";
    ctx.stroke();
    if(inScale){ctx.fillStyle="aliceblue";ctx.fillText(midiToNoteName(m),15,y-2);}
  }
}
drawScale();

let audioContext=null, analyser=null, src=null, raf=null, stream=null;
let detections=[];
const bufSize=2048;
function autoCorrelate(buf,sr){
  let SIZE=buf.length;let rms=0;
  for(let i=0;i<SIZE;i++){rms+=buf[i]*buf[i];}
  rms=Math.sqrt(rms/SIZE);
  if(rms<0.01)return -1;
  const c=new Array(SIZE).fill(0);
  for(let i=0;i<SIZE;i++){for(let j=0;j<SIZE-i;j++){c[i]+=buf[j]*buf[j+i];}}
  let d=0;while(c[d]>c[d+1])d++;
  let maxval=-1,maxpos=-1;
  for(let i=d;i<SIZE;i++){if(c[i]>maxval){maxval=c[i];maxpos=i;}}
  if(maxpos===-1)return -1;
  let freq=sr/maxpos;
  if(freq>2000||freq<20)return -1;
  return freq;
}

function updatePitch(){
  if(!audioContext)return;
  const buf=new Float32Array(bufSize);
  analyser.getFloatTimeDomainData(buf);
  const freq=autoCorrelate(buf,audioContext.sampleRate);
  if(freq!==-1){
    const midi=freqToMidi(freq);
    const range=parseInt(zoom.value);
    const center=60;
    const min=center-range/2;
    const max=center+range/2;
    const y=canvas.height-((midi-min)/range)*canvas.height;
    const map=system.value==="western"?WESTERN:HINDUSTANI;
    const pattern=map[scaleSelect.value];
    const keyIndex=NOTE_NAMES.indexOf(keySelect.value);
    const rel=(Math.round(midi)-keyIndex+12)%12;
    const inScale=pattern.includes(rel);

    pointer.style.top=`${y}px`;
    pointer.style.background=inScale?"var(--good)":"var(--bad)";
    noteInfo.innerHTML=`Note: <b>${midiToNoteName(midi)}</b> | Frequency: <b>${freq.toFixed(1)} Hz</b>`;
    detections.push({inScale});
  }
  raf=requestAnimationFrame(updatePitch);
}

startBtn.onclick=async()=>{
  if(audioContext)return;
  try{
    stream=await navigator.mediaDevices.getUserMedia({audio:true});
    audioContext=new AudioContext();
    analyser=audioContext.createAnalyser();
    analyser.fftSize=bufSize;
    src=audioContext.createMediaStreamSource(stream);
    src.connect(analyser);
    micStatus.textContent="Microphone: running";
    startBtn.disabled=true;
    stopBtn.disabled=false;
    startBtn.classList.add("active");
    detections=[];
    drawScale();
    updatePitch();
  }catch(e){
    alert("Mic access denied.");
  }
};

stopBtn.onclick=()=>{
  if(!audioContext)return;
  audioContext.close();
  audioContext=null;
  if(stream) stream.getTracks().forEach(t=>t.stop());
  cancelAnimationFrame(raf);
  startBtn.disabled=false;
  stopBtn.disabled=true;
  startBtn.classList.remove("active");
  micStatus.textContent="Microphone: stopped";
  showAnalytics();
};

function showAnalytics(){
  if(detections.length===0)return;
  let correct=detections.filter(d=>d.inScale).length;
  let wrong=detections.length-correct;
  let acc=((correct/detections.length)*100).toFixed(1);
  analyticsDiv.style.display="block";
  analyticsDiv.innerHTML=`<b>Session Report:</b><br>
  ✅ Correct: ${correct}<br>
  ❌ Wrong: ${wrong}<br>
  🎯 Accuracy: <b style="color:${acc>70?'var(--good)':'var(--bad)'}">${acc}%</b>`;
}

zoom.oninput=()=>{zoomVal.textContent=zoom.value;drawScale();};
system.onchange=()=>{populate();drawScale();};
scaleSelect.onchange=drawScale;
keySelect.onchange=drawScale;






// products

/* ====== Fixed Product Manager (paste to replace your current <script> block) ====== */

(function () {
  // ensure container exists
  const cont = document.getElementById('cont');
  if (!cont) return console.warn('No #cont element found');

  // enforce 3-per-row grid layout (won't overwrite your CSS file)
  cont.style.display = 'grid';
  cont.style.gridTemplateColumns = 'repeat(3, 1fr)';
  cont.style.gap = '20px';
  cont.style.alignItems = 'start';

  let products = [];
  try { products = JSON.parse(localStorage.getItem('drProducts')) || []; } catch (e) { products = []; }

  // utility: convert file -> base64
  function fileToBase64(file) {
    return new Promise((res, rej) => {
      const reader = new FileReader();
      reader.onload = () => res(reader.result);
      reader.onerror = () => rej(new Error('file read error'));
      reader.readAsDataURL(file);
    });
  }

  // render saved products BEFORE the existing .add-pro button (so layout stays)
  function renderSavedProducts() {
    // remove previously rendered saved-product elements
    cont.querySelectorAll('.saved-product').forEach(el => el.remove());

    const addBtn = cont.querySelector('.add-pro');
    products.forEach((p, idx) => {
      const html = `
        <div class="pro saved-product" data-index="${idx}">
          <img src="${p.img}" alt="product">
          <div class="des">
            <span>DR</span>
            <h5>${escapeHtml(p.name)}</h5>
            <h4>₹${escapeHtml(p.price)}</h4>
          </div>
          <button class="delete-pro" data-del="${idx}" style="position:absolute; top:8px; right:8px; background:#ff4d4d; color:#fff; border:none; padding:6px; border-radius:6px; cursor:pointer">Delete</button>
        </div>
      `;
      if (addBtn) addBtn.insertAdjacentHTML('beforebegin', html);
      else cont.insertAdjacentHTML('beforeend', html);
    });

    attachCardButtons();
  }

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (m) => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[m]));
  }

  // create editable card (only one at a time)
  function createEditableCard() {
    // if an edit card already exists, focus it
    if (cont.querySelector('.edit-card')) {
      cont.querySelector('.edit-card').scrollIntoView({behavior:'smooth'});
      return;
    }

    const addBtn = cont.querySelector('.add-pro');
    const html = `
      <div class="pro edit-card" style="position:relative; padding:10px; box-sizing:border-box;">
        <input type="file" class="pro-img-input" accept="image/*" style="display:block; margin-bottom:8px;">
        <img src="DR css/default.png" class="preview-img" style="width:100%; height:160px; object-fit:cover; border-radius:10px; margin-bottom:8px;">
        <input type="text" class="pro-name" placeholder="Product Name" style="display:block; width:100%; margin-bottom:8px; padding:8px;">
        <input type="number" class="pro-price" placeholder="Price (₹)" style="display:block; width:100%; margin-bottom:8px; padding:8px;">
        <div style="display:flex; gap:8px;">
          <button class="publish-pro" style="flex:1; padding:8px; background:#2143ff; color:#fff; border:none; border-radius:8px; cursor:pointer;">Publish</button>
          <button class="remove-temp" style="flex:1; padding:8px; background:#ccc; color:#000; border:none; border-radius:8px; cursor:pointer;">Cancel</button>
        </div>
      </div>
    `;
    if (addBtn) addBtn.insertAdjacentHTML('beforebegin', html);
    else cont.insertAdjacentHTML('beforeend', html);

    const card = cont.querySelector('.edit-card');
    const imgInput = card.querySelector('.pro-img-input');
    const previewImg = card.querySelector('.preview-img');
    const removeBtn = card.querySelector('.remove-temp');
    const publishBtn = card.querySelector('.publish-pro');

    imgInput.addEventListener('change', () => {
      const file = imgInput.files && imgInput.files[0];
      if (file) previewImg.src = URL.createObjectURL(file);
    });

    removeBtn.addEventListener('click', () => card.remove());

    publishBtn.addEventListener('click', async () => {
      const name = card.querySelector('.pro-name').value.trim();
      const price = card.querySelector('.pro-price').value.trim();
      const file = imgInput.files && imgInput.files[0];

      if (!name || !price) {
        return alert('Enter name & price');
      }
      if (!file) {
        return alert('Select product image');
      }

      try {
        const base64 = await fileToBase64(file);
        products.push({ name, price, img: base64 });
        localStorage.setItem('drProducts', JSON.stringify(products));
        card.remove();
        renderSavedProducts();
      } catch (err) {
        console.error(err);
        alert('Failed to read image');
      }
    });
  }

  // attach delete handlers (recompute indices safely)
  function attachCardButtons() {
    // delete buttons
    cont.querySelectorAll('.delete-pro').forEach(btn => {
      btn.onclick = function (e) {
        e.stopPropagation();
        const idx = Number(btn.getAttribute('data-del'));
        if (!Number.isFinite(idx)) return;
        if (!confirm('Delete this product?')) return;
        products.splice(idx, 1);
        localStorage.setItem('drProducts', JSON.stringify(products));
        renderSavedProducts();
      };
    });

    // clicking on saved product (optional) -> go to Buy page with encoded name
    cont.querySelectorAll('.saved-product').forEach(card => {
      card.onclick = function (ev) {
        // avoid when delete button clicked
        if (ev.target.closest('.delete-pro')) return;
        const idx = Number(card.dataset.index);
        const p = products[idx];
        if (!p) return;
        // navigate to Buy.html?product=<name> (encode)
        const q = encodeURIComponent(p.name);
        window.location.href = `Buy.html?product=${q}`;
      };
    });
  }

  // initial bind for .add-pro (if present)
  const addBtn = cont.querySelector('.add-pro');
  if (addBtn) {
    addBtn.addEventListener('click', (e) => {
      e.preventDefault();
      createEditableCard();
    });
  } else {
    console.warn('.add-pro button not found inside #cont');
  }

  // render existing saved products now
  renderSavedProducts();

})();










// buy page 


 
      document.addEventListener("DOMContentLoaded", () => {
        const params = new URLSearchParams(window.location.search);
        const productKey = params.get("product");

        // Product Database
        const products = {
          samplepack: {
            name: "DR Sample Pack",
            title: "DR Complete Sample Pack",
            desc: "Get all the high-quality DR samples for your next hit song. Includes drums, loops,   one-shots, and more!",
            price: "₹39",
            img: "certificates/DR SAMPLE PACK.png",
            payment: "https://rzp.io/l/dr-samplepack" // Razorpay shortlink example
          },
          soundpack: {
            name: "DR Sound Pack",
            title: "DR Sound Pack | Presets",
            desc: "Exclusive DR sound presets for synths and plugins. Perfect for professional mixing and mastering.",
            price: "₹49",
            img: "DR css/DR SOUND PACK.png",
            payment: "https://rzp.io/l/dr-soundpack"
          },
          demand: {
            name: "DR Beat | Demand |",
            title: "DR Beat | Demand |",
            desc: "A free exclusive DR beat to kickstart your creative journey. Download and use freely.",
            price: "₹0",
            img: "certificates/DEMAND [DR Beat 1].png",
            payment: "https://drive.google.com/your-download-link" // Free download link
          }
        };

        const product = products[productKey];

        if (!product) {
          document.getElementById("buy-page").innerHTML = "<h2>Product not found.</h2>";
          return;
        }

        // Inject product info
        document.getElementById("product-title").textContent = product.title;
        document.getElementById("product-desc").textContent = product.desc;
        document.getElementById("product-price").textContent = product.price;
        document.getElementById("product-image").src = product.img;

        // Buy Button
        // Go to custom payment page
document.getElementById("buy-btn").addEventListener("click", () => {
  const query = `pay.html?product=${productKey}`;
  window.location.href = query;
});

      });
    
