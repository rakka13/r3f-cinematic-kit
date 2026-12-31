import React from "react";
import { Composition, registerRoot } from "remotion";
import { CAR_FRAMES, CarDrive } from "./CarDrive";
import { CVT_FRAMES, CvtDrive } from "./CvtDrive";
import { ENGINE_FRAMES, EngineCycle } from "./EngineCycle";
import { FACADES_FRAMES, Facades } from "./Facades";
import { LAYERS_FRAMES, Layers } from "./Layers";
import { REFLECTION_FRAMES, Reflection } from "./Reflection";
import { SCOOTER_FRAMES, ScooterRide } from "./ScooterRide";
import { STREETS_FRAMES, StreetFlight } from "./StreetFlight";
import { FPS } from "./world";

const size = { fps: FPS, width: 1280, height: 720 };

registerRoot(() => (
  <>
    <Composition id="Layers" component={Layers} durationInFrames={LAYERS_FRAMES} {...size} />
    <Composition id="Reflection" component={Reflection} durationInFrames={REFLECTION_FRAMES} {...size} />
    <Composition id="Facades" component={Facades} durationInFrames={FACADES_FRAMES} {...size} />
    <Composition id="StreetFlight" component={StreetFlight} durationInFrames={STREETS_FRAMES} {...size} />
    <Composition id="ScooterRide" component={ScooterRide} durationInFrames={SCOOTER_FRAMES} {...size} />
    <Composition id="CarDrive" component={CarDrive} durationInFrames={CAR_FRAMES} {...size} />
    <Composition id="CvtDrive" component={CvtDrive} durationInFrames={CVT_FRAMES} {...size} />
    <Composition id="EngineCycle" component={EngineCycle} durationInFrames={ENGINE_FRAMES} {...size} />
  </>
));
