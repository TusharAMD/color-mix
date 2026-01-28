const videoElement = document.getElementById('webcam');
const canvasElement = document.getElementById('canvas');
const ctx = canvasElement.getContext('2d');

let stages = 1;
let distanceBetweenWrists = 0;

canvasElement.width = 640;
canvasElement.height = 480;

// Initialize MediaPipe Hands
const hands = new Hands({
  locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
});

const segmenter = new SelfieSegmentation({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/${file}`
});

const faceMesh = new FaceMesh({
  locateFile: (file) =>
    `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
});




segmenter.setOptions({
      modelSelection: 1
    });

hands.setOptions({
  maxNumHands: 2,
  modelComplexity: 1,
  minDetectionConfidence: 0.7,
  minTrackingConfidence: 0.5
});

faceMesh.setOptions({
  maxNumFaces: 1,
  refineLandmarks: true,
  minDetectionConfidence: 0.6,
  minTrackingConfidence: 0.6
});

function perpendicularPoint(target, joint, offset, canvasWidth, canvasHeight) {
  const dx = target.x - joint.x;
  const dy = target.y - joint.y;
  const z = target.z
  const len = Math.hypot(dx, dy);
  const side = { x: -dy / len, y: dx / len };

  return {
    px: target.x * canvasWidth + side.x * offset,
    py: target.y * canvasHeight + side.y * offset
  };
}

function addPerpPoints(pointsArr, lm, joint, offset, ctx, color) {
    const p1 = perpendicularPoint(lm, joint, -offset, canvasElement.width, canvasElement.height);
    const p2 = perpendicularPoint(lm, joint,  offset, canvasElement.width, canvasElement.height);

    // draw
    //ctx.fillStyle = color;
    //ctx.beginPath();
    //ctx.arc(p1.px, p1.py, 3, 0, Math.PI * 2);
    //ctx.arc(p2.px, p2.py, 3, 0, Math.PI * 2);
    //ctx.fill();

    // collect points
    pointsArr.push(
        { x: p1.px, y: p1.py },
        { x: p2.px, y: p2.py }
    );
}

function jitterPoints(points, amount = 3) {
  return points.map(p => ({
    x: p.x + (Math.random() - 0.5) * amount,
    y: p.y + (Math.random() - 0.5) * amount
  }));
}

function drawWetBase(ctx, points, color) {
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let j = 1; j < points.length; j++) {
      ctx.lineTo(
        points[j].x + (Math.random() - 0.5) * 2,
        points[j].y + (Math.random() - 0.5) * 2
      );
    }
    ctx.closePath();

    ctx.fillStyle = `rgba(${color.r},${color.g},${color.b},0.12)`;
    ctx.fill();
  }
}


function mixHexColors(hex1, hex2) {
  // Remove #
  hex1 = hex1.replace('#', '');
  hex2 = hex2.replace('#', '');

  // Convert to RGB
  const r1 = parseInt(hex1.substring(0, 2), 16);
  const g1 = parseInt(hex1.substring(2, 4), 16);
  const b1 = parseInt(hex1.substring(4, 6), 16);

  const r2 = parseInt(hex2.substring(0, 2), 16);
  const g2 = parseInt(hex2.substring(2, 4), 16);
  const b2 = parseInt(hex2.substring(4, 6), 16);

  // Average each channel
  const r = Math.round((r1 + r2) / 2);
  const g = Math.round((g1 + g2) / 2);
  const b = Math.round((b1 + b2) / 2);

  // Convert back to hex
  return (
    '#' +
    r.toString(16).padStart(2, '0') +
    g.toString(16).padStart(2, '0') +
    b.toString(16).padStart(2, '0')
  );
}

function distance2D(p1, p2) {
  const dx = p1.x - p2.x;
  const dy = p1.y - p2.y;
  return Math.hypot(dx, dy);
}




const rules = {
    8:  { joint: 6,  offset: 5 },   // index tip
    5:  { joint: 6,  offset: 5 },   // index base
    12: { joint: 10, offset: 5 },   // middle tip
    9:  { joint: 10, offset: 5 },   // middle base
    16: { joint: 14, offset: 5 },   // ring tip
    13: { joint: 14, offset: 5 },   // ring base
    20: { joint: 18, offset: 5 },   // pinky tip
    17: { joint: 18, offset: 5 },   // pinky base
    4:  { joint: 2,  offset: 5 },   // thumb tip
    2:  { joint: 4,  offset: 5 },   // thumb base
    0:  { joint: 5,  offset: 20 }   // wrist
};



let faceResults = null;

faceMesh.onResults((results) => {
  faceResults = results;
});


function drawFaceMask(ctx, landmarks) {
  if (!landmarks || landmarks.length === 0) return;

  const face = landmarks[0];

  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "black";

  ctx.beginPath();

  ctx.moveTo(0, 0);
  ctx.lineTo(canvasElement.width, 0);


  ctx.lineTo(canvasElement.width, canvasElement.height);


  const jaw = [
    454, 365, 379, 378, 400,
    377, 152, 172, 58, 132,
    93, 234
  ];

  jaw.forEach((i, idx) => {
    const x = face[i].x * canvasElement.width;
    const y = face[i].y * canvasElement.height + 6; // 🔥 push slightly DOWN

    if (idx === 0) ctx.lineTo(x, y);
    else ctx.lineTo(x, y);
  });

  // 4️⃣ Close shape on left side
  ctx.lineTo(0, canvasElement.height);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}




function getFaceCenter(face) {
  let cx = 0, cy = 0;
  for (let p of face) {
    cx += p.x;
    cy += p.y;
  }
  return {
    x: cx / face.length,
    y: cy / face.length
  };
}





segmenter.onResults((results) => {
  if (stages !== 3) return;

  ctx.clearRect(0, 0, canvasElement.width, canvasElement.height);
  ctx.drawImage(results.image, 0, 0, canvasElement.width, canvasElement.height);

  const shirtColor = mixHexColors(
    document.getElementById("left-color").value,
    document.getElementById("right-color").value
  );

  // --- temp canvas for person mask ---
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = canvasElement.width;
  maskCanvas.height = canvasElement.height;
  const maskCtx = maskCanvas.getContext("2d");

  // draw selfie mask
  maskCtx.drawImage(
    results.segmentationMask,
    0,
    0,
    canvasElement.width,
    canvasElement.height
  );


  if (faceResults?.multiFaceLandmarks) {
    maskCtx.globalCompositeOperation = "destination-out";
    drawFaceMask(maskCtx, faceResults.multiFaceLandmarks);
  }


  maskCtx.globalCompositeOperation = "source-in";
  maskCtx.fillStyle = shirtColor + "80";
  maskCtx.fillRect(0, 0, canvasElement.width, canvasElement.height);

  ctx.drawImage(maskCanvas, 0, 0);
});


hands.onResults((results) => {
    ctx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    ctx.drawImage(results.image, 0, 0, canvasElement.width, canvasElement.height);

    let leftColor = document.getElementById("left-color").value;
    let rightColor = document.getElementById("right-color").value;
    //console.log("Left hand color: " + leftColor);
    //console.log("Right hand color: " + rightColor);


    //Stage 2 Process
    let leftWrist = null;
    let rightWrist = null;  

    if (results.multiHandLandmarks && results.multiHandedness) {
        for (let i = 0; i < results.multiHandLandmarks.length; i++) {

            const handLandmarks = results.multiHandLandmarks[i];
            const handedness = results.multiHandedness[i].label; 

            const wrist = handLandmarks[0]; // wrist
            const wristPoint = {
            x: wrist.x * canvasElement.width,
            y: wrist.y * canvasElement.height
            };

            if (handedness === "Left") {
            leftWrist = wristPoint;
            } else if (handedness === "Right") {
            rightWrist = wristPoint;
            }

            if (leftWrist && rightWrist) {
            const d = distance2D(leftWrist, rightWrist);
            distanceBetweenWrists = d;

            if (d < 100) {
                stages = 2;
                //stage two triggered
            } else {

            }

            // debug
            ctx.fillStyle = "white";
            ctx.fillText(`Distance: ${Math.round(d)}`, 10, 20);
            }

            
            if(handLandmarks[0].z>7.0e-7 && stages===2){
                console.log("Hand too close");
                stages = 3;
            }
            


            let color;

            if (stages === 1) {
            color = handedness === "Left"
                ? rightColor
                : leftColor;
            } 
            else if (stages === 2 || stages === 3) {
            color = mixHexColors(leftColor, rightColor);
            }

            //console.log(handLandmarks);

            const img = new Image();
            img.src = '1.png';

            /*
                const points = [
                    { x: 100, y: 150 },
                    { x: 200, y: 120 },
                    { x: 250, y: 200 },
                    { x: 150, y: 250 }
                ];

                // 1️⃣ Create polygon path
                ctx.beginPath();
                ctx.moveTo(points[0].x, points[0].y);
                for (let i = 1; i < points.length; i++) {
                    ctx.lineTo(points[i].x, points[i].y);
                }
                ctx.closePath();

                // 2️⃣ Fill texture first (fully opaque)
                const pattern = ctx.createPattern(img, 'repeat');
                ctx.fillStyle = pattern;
                ctx.fill();

                // 3️⃣ Fill top color
                ctx.fillStyle = 'rgba(0, 0, 255, 0.5)'; // alpha here controls top color opacity
                ctx.fill();
            */



            let points = [];
            for (let j = 0; j < handLandmarks.length; j++){

                const lm = handLandmarks[j];

                const rule = rules[j];
                if (!rule) continue;

                addPerpPoints(
                    points,
                    handLandmarks[j],
                    handLandmarks[rule.joint],
                    rule.offset,
                    ctx,
                    color,
                );

                /*
                if (j === 8) { // index finger tip
                    const { px, py } = perpendicularPoint(lm, handLandmarks[6], -5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px, py, 3, 0, Math.PI * 2);
                    ctx.fill();

                    const { px: px1, py: py1 } = perpendicularPoint(lm, handLandmarks[6], 5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px1, py1, 3, 0, Math.PI * 2);
                    ctx.fill();
                }

                if (j === 5) { // index finger bottom
                    const { px, py } = perpendicularPoint(lm, handLandmarks[6], -5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px, py, 3, 0, Math.PI * 2);
                    ctx.fill();

                    const { px: px1, py: py1 } = perpendicularPoint(lm, handLandmarks[14], 5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px1, py1, 3, 0, Math.PI * 2);
                    ctx.fill();
                }

                if (j === 12) { // second finger tip
                    const { px, py } = perpendicularPoint(lm, handLandmarks[6], -5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px, py, 3, 0, Math.PI * 2);
                    ctx.fill();

                    const { px: px1, py: py1 } = perpendicularPoint(lm, handLandmarks[10], 5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px1, py1, 3, 0, Math.PI * 2);
                    ctx.fill();
                }

                if (j === 9) { // second finger bottom
                    const { px, py } = perpendicularPoint(lm, handLandmarks[6], -5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px, py, 3, 0, Math.PI * 2);
                    ctx.fill();

                    const { px: px1, py: py1 } = perpendicularPoint(lm, handLandmarks[10], 5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px1, py1, 3, 0, Math.PI * 2);
                    ctx.fill();
                }

                if (j === 16) { // ring finger tip
                    const { px, py } = perpendicularPoint(lm, handLandmarks[6], -5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px, py, 3, 0, Math.PI * 2);
                    ctx.fill();

                    const { px: px1, py: py1 } = perpendicularPoint(lm, handLandmarks[14], 5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px1, py1, 3, 0, Math.PI * 2);
                    ctx.fill();
                }
                if (j === 13) { // ring finger bottom
                    const { px, py } = perpendicularPoint(lm, handLandmarks[6], -5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px, py, 3, 0, Math.PI * 2);
                    ctx.fill();

                    const { px: px1, py: py1 } = perpendicularPoint(lm, handLandmarks[14], 5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px1, py1, 3, 0, Math.PI * 2);
                    ctx.fill();
                }

                if (j === 20) { // pinky finger tip
                    const { px, py } = perpendicularPoint(lm, handLandmarks[6], -5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px, py, 3, 0, Math.PI * 2);
                    ctx.fill();

                    const { px: px1, py: py1 } = perpendicularPoint(lm, handLandmarks[18], 5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px1, py1, 3, 0, Math.PI * 2);
                    ctx.fill();
                }
                if (j === 17) { // pinky finger bottom
                    const { px, py } = perpendicularPoint(lm, handLandmarks[6], -5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px, py, 3, 0, Math.PI * 2);
                    ctx.fill();

                    const { px: px1, py: py1 } = perpendicularPoint(lm, handLandmarks[18], 5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px1, py1, 3, 0, Math.PI * 2);
                    ctx.fill();
                }

                if (j === 4) { // thumb finger tip
                    const { px, py } = perpendicularPoint(lm, handLandmarks[6], -5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px, py, 3, 0, Math.PI * 2);
                    ctx.fill();

                    const { px: px1, py: py1 } = perpendicularPoint(lm, handLandmarks[2], 5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px1, py1, 3, 0, Math.PI * 2);
                    ctx.fill();
                }

                if (j === 2) { // thumb finger tip
                    const { px, py } = perpendicularPoint(lm, handLandmarks[6], -5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px, py, 3, 0, Math.PI * 2);
                    ctx.fill();

                    const { px: px1, py: py1 } = perpendicularPoint(lm, handLandmarks[4], 5, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px1, py1, 3, 0, Math.PI * 2);
                    ctx.fill();
                }

                if (j === 0) { // thumb finger tip
                    const { px, py } = perpendicularPoint(lm, handLandmarks[6], -20, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px, py, 3, 0, Math.PI * 2);
                    ctx.fill();

                    const { px: px1, py: py1 } = perpendicularPoint(lm, handLandmarks[5], 20, canvasElement.width, canvasElement.height);

                    ctx.fillStyle = "red";
                    ctx.beginPath();
                    ctx.arc(px1, py1, 3, 0, Math.PI * 2);
                    ctx.fill();
                }
                    */


                


                /*
                if (j === 8) { // index finger tip
                const tip = lm;          // tip
                const pip = handLandmarks[6]; // joint below tip

                // perpendicular unit vector
                const len = Math.hypot(tip.x - pip.x, tip.y - pip.y);
                const side = { x: -(tip.y - pip.y) / len, y: (tip.x - pip.x) / len };

                const offset = -2; // distance in pixels
                const px = tip.x * canvasElement.width + side.x * offset;
                const py = tip.y * canvasElement.height + side.y * offset;

                // draw perpendicular point
                ctx.fillStyle = "red";
                ctx.beginPath();
                ctx.arc(px, py, 6, 0, Math.PI * 2);
                ctx.fill();
                }*/


                /*
                const lm = handLandmarks[j];
                const x = lm.x * canvasElement.width;
                const y = lm.y * canvasElement.height;
                ctx.beginPath();
                ctx.arc(x, y, 6, 0, Math.PI * 2);
                ctx.fillStyle = color;
                ctx.fill();
                */
                
            }
            
            let newPoints = [];
            if (handedness === "Left") {
            newPoints[0] = points[0];
            newPoints[1] = points[1];
            newPoints[2] = points[19];
            newPoints[3] = points[20];
            newPoints[4] = points[21];
            newPoints[5] = points[18];
            newPoints[6] = points[15];
            newPoints[7] = points[16];
            newPoints[8] = points[17];
            newPoints[9] = points[14];
            newPoints[10] = points[11];
            newPoints[11] = points[12];
            newPoints[12] = points[13];
            newPoints[13] = points[10];
            newPoints[14] = points[7];
            newPoints[15] = points[8];
            newPoints[16] = points[9];
            newPoints[17] = points[6];
            newPoints[18] = points[3];
            newPoints[19] = points[4];
            newPoints[20] = points[5];
            newPoints[21] = points[2];
            }
            else {
            newPoints[0] = points[0];
            newPoints[1] = points[1];
            newPoints[2] = points[3];
            newPoints[3] = points[4];
            newPoints[4] = points[5];
            newPoints[5] = points[2];
            newPoints[6] = points[7];
            newPoints[7] = points[8];
            newPoints[8] = points[9];
            newPoints[9] = points[6];
            newPoints[10] = points[11];
            newPoints[11] = points[12];
            newPoints[12] = points[13];
            newPoints[13] = points[10];
            newPoints[14] = points[15];
            newPoints[15] = points[16];
            newPoints[16] = points[17];
            newPoints[17] = points[14];
            newPoints[18] = points[19];
            newPoints[19] = points[20];
            newPoints[20] = points[21];
            newPoints[21] = points[18];

            }

            const roughPoints = jitterPoints(newPoints, 4);
            /*
            ctx.font = "12px Arial";
            ctx.fillStyle = "green";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";

            for (let i = 0; i < points.length; i++) {
            const p = points[i];

            // draw point
            ctx.beginPath();
            ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
            ctx.fill();

            // draw number (1-based index)
            ctx.fillText(i + 1, p.x + 6, p.y);
            }
            */


            ctx.beginPath();

            for (let i = 0; i < roughPoints.length; i++) {
            const p0 = roughPoints[i];
            const p1 = roughPoints[(i + 1) % roughPoints.length];

            const midX = (p0.x + p1.x) / 2;
            const midY = (p0.y + p1.y) / 2;

            if (i === 0) {
                ctx.moveTo(midX, midY);
            } else {
                ctx.quadraticCurveTo(p0.x, p0.y, midX, midY);
            }
            }

            ctx.closePath();
            //console.log("Stage: " + stages);
            //console.log("Distance between wrists: " + distanceBetweenWrists);
            if (!(stages === 2 && distanceBetweenWrists < 100)) {
            const pattern = ctx.createPattern(img, 'repeat');
            ctx.fillStyle = pattern;
            ctx.fill();
            
            color = color + "C0"; // add alpha
            ctx.fillStyle = color;
            ctx.fill();
            }



        /*
        for (let lm of handLandmarks) {
            const x = lm.x * canvasElement.width;
            const y = lm.y * canvasElement.height;

            ctx.beginPath();
            ctx.arc(x, y, 6, 0, Math.PI * 2);
            ctx.fillStyle = color;
            ctx.fill();
        }*/
    }
  }
});


// Initialize camera
const camera = new Camera(videoElement, {
  onFrame: async () => {
    await hands.send({ image: videoElement });
    await segmenter.send({ image: videoElement });
    await faceMesh.send({ image: videoElement });
  },
  width: 640,
  height: 480
});
camera.start();
