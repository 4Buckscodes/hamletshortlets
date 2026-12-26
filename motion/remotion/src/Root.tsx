import { Composition, Folder } from "remotion";
import { OwnersDay } from "./OwnersDay";
import { EmptyNights } from "./videos/EmptyNights";
import { YourRules } from "./videos/YourRules";
import { LondonLekki } from "./videos/LondonLekki";
import { AgentEarn } from "./videos/AgentEarn";
import { AgentNetwork } from "./videos/AgentNetwork";
import { FPS } from "./anim";
import { Still } from "remotion";
import { Post } from "./social/Posts";
import { DecemberFlyer } from "./social/December";
import { CarouselSlide } from "./social/Carousel";
import { StoryFilm } from "./film/StoryFilm";
import { MoneyFilm } from "./film/MoneyFilm";
import { MythsFilm } from "./film/MythsFilm";
import { GlowFilm } from "./film/GlowFilm";
import { BrandFilm } from "./film/BrandFilm";
import { ChecklistFilm } from "./film/ChecklistFilm";
import { QAFilm } from "./film/QAFilm";
import { HeroFilm } from "./film/HeroFilm";
import { Lab } from "./pro/Lab";
import { AdeToy } from "./pro/Ade3D";
import { OwnerExplainer } from "./explain/OwnerExplainer";
import { ManagerExplainer } from "./explain/ManagerExplainer";
import { GuestExplainer } from "./explain/GuestExplainer";
import { HoratioExplainer } from "./explain/HoratioExplainer";
import { AgentExplainer } from "./explain/AgentExplainer";
import { GuestPhotos } from "./videos/GuestPhotos";
import { RingLight } from "./videos/RingLight";
import { GuestDecember } from "./videos/GuestDecember";
import { LightFilm } from "./uses/LightFilm";
import { RestFilm } from "./uses/RestFilm";
import { ShootFilm } from "./uses/ShootFilm";
import { TechFilm } from "./uses/TechFilm";
import { WeddingFilm } from "./uses/WeddingFilm";
import { WorkFilm } from "./uses/WorkFilm";
import { CastArrival, CastDiaspora, CastGroupChat, CastParent, CastPrice, CastWeekend } from "./cast/CastReels";
import { totalFrames } from "./kit/kit";

const V = { width: 1080, height: 1920, fps: FPS };

export const RemotionRoot: React.FC = () => (
  <>
    <Folder name="Owner-campaign">
      <Composition id="EmptyNights" component={EmptyNights} {...V} durationInFrames={totalFrames("emptyNights")} />
      <Composition id="YourRules" component={YourRules} {...V} durationInFrames={totalFrames("yourRules")} />
      <Composition id="LondonLekki" component={LondonLekki} {...V} durationInFrames={totalFrames("londonLekki")} />
    </Folder>
    <Folder name="Agent-campaign-3D">
      <Composition id="AgentEarn" component={AgentEarn} {...V} durationInFrames={totalFrames("agentEarn")} />
      <Composition id="AgentNetwork" component={AgentNetwork} {...V} durationInFrames={totalFrames("agentNetwork")} />
    </Folder>
    <Folder name="Guest-campaign">
      <Composition id="GuestPhotos" component={GuestPhotos} {...V} durationInFrames={totalFrames("guestPhotos")} />
      <Composition id="RingLight" component={RingLight} {...V} durationInFrames={totalFrames("viralRingLight")} />
      <Composition id="GuestDecember" component={GuestDecember} {...V} durationInFrames={totalFrames("guestDecember")} />
    </Folder>
    <Folder name="Use-cases">
      <Composition id="ShootFilm" component={ShootFilm} {...V} durationInFrames={totalFrames("useShoot")} />
      <Composition id="RestFilm" component={RestFilm} {...V} durationInFrames={totalFrames("useRest")} />
      <Composition id="WeddingFilm" component={WeddingFilm} {...V} durationInFrames={totalFrames("useWedding")} />
      <Composition id="LightFilm" component={LightFilm} {...V} durationInFrames={totalFrames("useLight")} />
      <Composition id="WorkFilm" component={WorkFilm} {...V} durationInFrames={totalFrames("useWork")} />
      <Composition id="TechFilm" component={TechFilm} {...V} durationInFrames={totalFrames("useTech")} />
    </Folder>
    <Folder name="Cast-UGC">
      <Composition id="CastDiaspora" component={CastDiaspora} {...V} durationInFrames={totalFrames("castDiaspora")} />
      <Composition id="CastGroupChat" component={CastGroupChat} {...V} durationInFrames={totalFrames("castGroupChat")} />
      <Composition id="CastArrival" component={CastArrival} {...V} durationInFrames={totalFrames("castArrival")} />
      <Composition id="CastWeekend" component={CastWeekend} {...V} durationInFrames={totalFrames("castWeekend")} />
      <Composition id="CastPrice" component={CastPrice} {...V} durationInFrames={totalFrames("castPrice")} />
      <Composition id="CastParent" component={CastParent} {...V} durationInFrames={totalFrames("castParent")} />
    </Folder>
    <Folder name="Explainers">
      <Composition id="OwnerExplainer" component={OwnerExplainer} {...V} durationInFrames={totalFrames("explainOwner")} />
      <Composition id="ManagerExplainer" component={ManagerExplainer} {...V} durationInFrames={totalFrames("explainManager")} />
      <Composition id="GuestExplainer" component={GuestExplainer} {...V} durationInFrames={totalFrames("explainGuest")} />
      <Composition id="AgentExplainer" component={AgentExplainer} {...V} durationInFrames={totalFrames("explainAgent")} />
      <Composition id="HoratioExplainer" component={HoratioExplainer} {...V} durationInFrames={totalFrames("explainHoratio")} />
    </Folder>
    <Folder name="Instagram-grid">
      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <Still key={n} id={`IGPost${n}`} component={Post} width={1080} height={1350} defaultProps={{ n }} />)}
    </Folder>
    <Folder name="December-flyer">
      <Still id="DecFeed" component={DecemberFlyer} width={1080} height={1350} defaultProps={{ format: "feed" as const }} />
      <Still id="DecStory" component={DecemberFlyer} width={1080} height={1920} defaultProps={{ format: "story" as const }} />
      <Still id="DecA4" component={DecemberFlyer} width={1240} height={1754} defaultProps={{ format: "a4" as const }} />
    </Folder>
    <Folder name="Films-60s">
      <Composition id="StoryFilm" component={StoryFilm} {...V} durationInFrames={totalFrames("filmStory")} />
      <Composition id="MoneyFilm" component={MoneyFilm} {...V} durationInFrames={totalFrames("filmMoney")} />
      <Composition id="MythsFilm" component={MythsFilm} {...V} durationInFrames={totalFrames("filmMyths")} />
      <Composition id="GlowFilm" component={GlowFilm} {...V} durationInFrames={totalFrames("filmGlow")} />
      <Composition id="BrandFilm" component={BrandFilm} {...V} durationInFrames={totalFrames("filmBrand")} />
      <Composition id="HeroFilm" component={HeroFilm} {...V} durationInFrames={totalFrames("filmHero")} />
      <Composition id="QAFilm" component={QAFilm} {...V} durationInFrames={totalFrames("filmQA")} />
      <Composition id="ChecklistFilm" component={ChecklistFilm} {...V} durationInFrames={totalFrames("filmChecklist")} />
    </Folder>
    <Still id="Carousel" component={CarouselSlide} width={1080} height={1350} defaultProps={{ c: 0, s: 0 }} />
    <Composition id="Lab" component={Lab} {...V} durationInFrames={60} />
    <Still id="AdeToy" component={AdeToy} width={1200} height={1500} defaultProps={{ outfit: "senator" as const, pose: "point" as const, expr: "grin" as const, turn: 0.3 }} />
    <Still id="AdeHook" component={AdeToy} width={1600} height={1200} defaultProps={{ outfit: "senator" as const, pose: "point" as const, expr: "grin" as const, turn: 0.35, scene: "printout" as const }} />
    <Still id="GoldKey" component={AdeToy} width={900} height={900} defaultProps={{ outfit: "senator" as const, pose: "point" as const, expr: "grin" as const, turn: 0.5, scene: "key" as const }} />
    <Folder name="Earlier">
      <Composition id="OwnersDay" component={OwnersDay} {...V} durationInFrames={24 * FPS} defaultProps={{ voiceover: true }} />
      <Composition id="OwnersDayMusicOnly" component={OwnersDay} {...V} durationInFrames={24 * FPS} defaultProps={{ voiceover: false }} />
    </Folder>
  </>
);
