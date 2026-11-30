import React, { useState, useEffect } from "react";
import { ScreenId, Mission, Transaction, CouponItem, UserProfile } from "./types";
import { INITIAL_MISSIONS, AVAILABLE_COUPONS } from "./data/mockData";
import { Header } from "./components/Header";
import { BottomNav } from "./components/BottomNav";
import { ToastContainer, ToastMessage } from "./components/Toast";
import { WelcomeScreen } from "./components/Screens/WelcomeScreen";
import { LoginScreen } from "./components/Screens/LoginScreen";
import { SignupScreen } from "./components/Screens/SignupScreen";
import { HomeScreen } from "./components/Screens/HomeScreen";
import { MissionsScreen } from "./components/Screens/MissionsScreen";
import { VerifyScreen } from "./components/Screens/VerifyScreen";
import { PointsScreen } from "./components/Screens/PointsScreen";
import { BenefitsScreen } from "./components/Screens/BenefitsScreen";
import { CouponScreen } from "./components/Screens/CouponScreen";
import { SportsScreen } from "./components/Screens/SportsScreen";
import { ProfileScreen } from "./components/Screens/ProfileScreen";
import { AdminScreen } from "./components/Screens/AdminScreen";
import { TestLabScreen } from "./components/Screens/TestLabScreen";
import { onAuthStateChanged, User as FirebaseUser } from "firebase/auth";
import {
  auth,
  signInWithEmail,
  signUpWithEmail,
  signOutUser,
  syncUserProfile,
  fetchUserProfile,
  saveTransaction,
  fetchUserTransactions,
  saveUserCoupon,
  fetchUserCoupons,
  updateUserCouponUsed
} from "./firebase";

const DEFAULT_USER: UserProfile = {
  name: "", email: "", points: 0, completedMissions: 0,
  co2SavedTotalG: 0, level: "새싹 서포터 🌱", avatarSeed: "green"
};
const DEFAULT_HISTORY: Transaction[] = [];
const publicScreens: ScreenId[] = ["welcome", "login", "signup"];

export default function App() {
  const [currentScreen, setCurrentScreen] = useState<ScreenId>("welcome");
  const [user, setUser] = useState<UserProfile>(DEFAULT_USER);
  const [history, setHistory] = useState<Transaction[]>(DEFAULT_HISTORY);
  const [myCoupons, setMyCoupons] = useState<CouponItem[]>([]);
  const [currentMission, setCurrentMission] = useState<Mission | null>(null);
  const [selectedCouponForExchange, setSelectedCouponForExchange] = useState<CouponItem | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let version = 0;
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      const request = ++version;
      setProfileReady(false);
      setLoadError(false);
      setFbUser(null);
      setUser(DEFAULT_USER);
      setHistory([]);
      setMyCoupons([]);
      setCurrentMission(null);
      setSelectedCouponForExchange(null);
      if (!currentUser || !currentUser.providerData.some(p => p.providerId === "password")) {
        if (currentUser) await signOutUser().catch(console.error);
        if (request !== version) return;
        setCurrentScreen("welcome");
        setAuthReady(true);
        return;
      }
      const active = () => request === version && auth.currentUser?.uid === currentUser.uid;
      try {
        let profile = await fetchUserProfile(currentUser.uid);
        if (!active()) return;
        if (!profile) {
          const initial: UserProfile = {
            ...DEFAULT_USER, name: currentUser.displayName || currentUser.email?.split("@")[0] || "GREEN FAN",
            email: currentUser.email || "", points: 1000, avatarSeed: currentUser.uid
          };
          await syncUserProfile(initial);
          if (!active()) return;
          await saveTransaction({ id: "tx-signup-bonus", title: "회원가입 웰컴 포인트", points: 1000, date: new Date().toLocaleDateString("ko-KR"), category: "bonus" });
          profile = initial;
        }
        const [txs, coupons] = await Promise.all([fetchUserTransactions(currentUser.uid), fetchUserCoupons(currentUser.uid)]);
        if (!active()) return;
        setUser({ ...DEFAULT_USER, ...profile, email: currentUser.email || "", avatarSeed: currentUser.uid });
        setHistory(txs);
        setMyCoupons(coupons);
        setFbUser(currentUser);
        setProfileReady(true);
        setCurrentScreen("home");
      } catch (error) {
        if (!active()) return;
        console.error(error);
        setLoadError(true);
      } finally {
        if (request === version) setAuthReady(true);
      }
    });
    return () => { version++; unsubscribe(); };
  }, []);

  const addToast = (type: "success" | "error" | "info", message: string) => {
    const id = Date.now().toString() + Math.random().toString().slice(2, 6);
    setToasts((prev) => [...prev, { id, type, message }]);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const handleNavigate = (screen: ScreenId) => {
    if (!publicScreens.includes(screen) && (!fbUser || !profileReady || auth.currentUser?.uid !== fbUser.uid)) {
      setCurrentScreen("login");
      return;
    }
    setCurrentScreen(screen);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleGoogleSignIn = () => handleNavigate("login");
  const handleQuickStart = () => handleNavigate("signup");

  const handleLogin = async (email: string, password?: string) => {
    if (!password) { addToast("error", "비밀번호를 입력해 주세요."); return; }
    try {
      await signInWithEmail(email, password);
    } catch (e) {
      addToast("error", "이메일 또는 비밀번호가 올바르지 않거나 로그인할 수 없습니다.");
    }
  };

  const handleSignup = async (name: string, email: string, password?: string) => {
    if (!password || password.length < 6) { addToast("error", "비밀번호를 6자 이상 입력해 주세요."); return; }
    try {
      await signUpWithEmail(name, email, password);
    } catch (e) {
      const code = (e as {code?: string}).code;
      addToast("error", code === "auth/email-already-in-use" ? "이미 가입된 이메일입니다." : "회원가입에 실패했습니다. 입력 정보를 확인해 주세요.");
    }
  };

  const handleLogout = async () => {
    try {
      await signOutUser();
      setCurrentScreen("welcome");
      addToast("info", "로그아웃 되었습니다.");
    } catch { addToast("error", "로그아웃에 실패했습니다. 다시 시도해 주세요."); }
  };

  const handleStartMission = (missionId: string) => {
    const mission = INITIAL_MISSIONS.find((m) => m.id === missionId);
    if (!mission) return;
    setCurrentMission(mission);
    handleNavigate("verify");
  };

  const handleSelectCoupon = (coupon: CouponItem) => {
    setSelectedCouponForExchange(coupon);
    handleNavigate("coupon");
  };

  const handleExchangeCoupon = (coupon: CouponItem): boolean => {
    if (user.points < coupon.requiredPoints) {
      addToast(
        "error",
        `포인트가 부족합니다. (현재: ${user.points.toLocaleString()}P / 필요: ${coupon.requiredPoints.toLocaleString()}P)`
      );
      return false;
    }

    const updatedPoints = user.points - coupon.requiredPoints;
    const updatedUser = { ...user, points: updatedPoints };
    setUser(updatedUser);

    const newCoupon: CouponItem = {
      ...coupon,
      id: "coupon-" + Date.now(),
      code: `${coupon.code.slice(0, 8)}-${Math.floor(1000 + Math.random() * 9000)}`,
      used: false
    };

    setMyCoupons((prev) => [newCoupon, ...prev]);

    const tx: Transaction = {
      id: "tx-coupon-" + Date.now(),
      title: `${coupon.title} 교환`,
      points: -coupon.requiredPoints,
      date: new Date().toLocaleDateString("ko-KR"),
      category: "coupon"
    };

    setHistory((prev) => [tx, ...prev]);

    // Sync to Firestore if authenticated
    if (auth.currentUser) {
      syncUserProfile(updatedUser).catch(console.error);
      saveUserCoupon(newCoupon).catch(console.error);
      saveTransaction(tx).catch(console.error);
    }

    addToast("success", `쿠폰이 발급되었습니다! 내 보유 쿠폰에서 바코드를 확인하세요.`);
    return true;
  };

  const handleUseCoupon = (couponId: string) => {
    const usedAt = new Date().toLocaleDateString("ko-KR") + " 현장 사용 완료";
    setMyCoupons((prev) =>
      prev.map((c) =>
        c.id === couponId
          ? {
              ...c,
              used: true,
              usedAt
            }
          : c
      )
    );

    if (auth.currentUser) {
      updateUserCouponUsed(couponId, usedAt).catch(console.error);
    }

    addToast("info", "쿠폰 현장 사용이 완료 처리되었습니다.");
  };

  const handleUpdateName = (newName: string) => {
    const updatedUser = { ...user, name: newName };
    setUser(updatedUser);
    if (auth.currentUser) {
      syncUserProfile(updatedUser).catch(console.error);
    }
    addToast("success", `닉네임이 '${newName}'으로 변경되었습니다.`);
  };

  const handleResetData = () => {
    addToast("info", "회원 계정의 데이터는 초기화하지 않습니다.");
  };

  if (!authReady || (auth.currentUser && !profileReady && !loadError)) {
    return <div className="p-8 text-center">로그인 정보를 확인하고 있습니다...</div>;
  }
  if (loadError) {
    return <div className="p-8 text-center">회원 정보를 불러오지 못했습니다. <button onClick={() => window.location.reload()}>다시 시도</button> <button onClick={handleLogout}>로그아웃</button></div>;
  }

  const allowed = !!fbUser && profileReady && auth.currentUser?.uid === fbUser.uid;
  const visibleScreen = allowed || publicScreens.includes(currentScreen) ? currentScreen : "welcome";

  return (
    <div className="min-h-screen bg-[#edf1eb] flex flex-col justify-start items-center text-[#202c24] select-text">
      {/* Toast Notification Container */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* Mobile App Viewport Container */}
      <div className="w-full max-w-[440px] min-h-screen bg-[#f6f8f4] relative overflow-x-hidden flex flex-col md:my-5 md:min-h-[calc(100vh-40px)] md:rounded-[28px] md:shadow-[0_12px_60px_rgba(23,42,21,0.12)] border border-[#e2e8df]">
        {/* App Header */}
        <Header
          currentScreen={visibleScreen}
          points={user.points}
          userName={user.name}
          onNavigate={handleNavigate}
        />

        {/* Screen Content Router */}
        <main className="flex-1 w-full">
          {visibleScreen === "welcome" && (
            <WelcomeScreen
              onNavigate={handleNavigate}
              onQuickStart={handleQuickStart}
              onGoogleSignIn={handleGoogleSignIn}
            />
          )}

          {visibleScreen === "login" && (
            <LoginScreen
              onNavigate={handleNavigate}
              onLogin={handleLogin}
              onGoogleSignIn={handleGoogleSignIn}
            />
          )}

          {visibleScreen === "signup" && (
            <SignupScreen onNavigate={handleNavigate} onSignup={handleSignup} />
          )}

          {visibleScreen === "home" && (
            <HomeScreen
              user={user}
              missions={INITIAL_MISSIONS}
              onNavigate={handleNavigate}
              onStartMission={handleStartMission}
            />
          )}

          {visibleScreen === "missions" && (
            <MissionsScreen
              missions={INITIAL_MISSIONS}
              onStartMission={handleStartMission}
              onNavigate={handleNavigate}
            />
          )}

          {visibleScreen === "verify" && (
            <VerifyScreen
              mission={currentMission}
              user={user}
              onNavigate={handleNavigate}
              onPointsAwarded={(reward, co2Grams, title) => {
                const newPoints = user.points + reward;
                const newMissionsCount = user.completedMissions + 1;
                const newCo2 = user.co2SavedTotalG + co2Grams;

                let newLevel = "새싹 서포터 🌱";
                if (newMissionsCount >= 5) newLevel = "에코 마스터 🌳";
                else if (newMissionsCount >= 2) newLevel = "초록 서포터 🌿";

                const updatedUser: UserProfile = {
                  ...user,
                  points: newPoints,
                  completedMissions: newMissionsCount,
                  co2SavedTotalG: newCo2,
                  level: newLevel
                };
                setUser(updatedUser);

                const newTx: Transaction = {
                  id: "tx-" + Date.now(),
                  title: `${title} AI 인증 승인`,
                  points: reward,
                  date: new Date().toLocaleDateString("ko-KR"),
                  category: "mission"
                };
                setHistory((prev) => [newTx, ...prev]);

                if (auth.currentUser) {
                  syncUserProfile(updatedUser).catch(console.error);
                  saveTransaction(newTx).catch(console.error);
                }

                addToast(
                  "success",
                  `AI 판독 통과! +${reward.toLocaleString()}P 적립 및 ${co2Grams}g CO₂ 절감!`
                );
              }}
            />
          )}

          {visibleScreen === "admin" && (
            <AdminScreen
              onNavigate={handleNavigate}
              adminEmail={user.email}
              onGrantUserPoints={(userId, points, title) => {
                const updatedUser = { ...user, points: user.points + points };
                setUser(updatedUser);
                const tx: Transaction = {
                  id: "tx-admin-" + Date.now(),
                  title,
                  points,
                  date: new Date().toLocaleDateString("ko-KR"),
                  category: "bonus"
                };
                setHistory((prev) => [tx, ...prev]);
                if (auth.currentUser) {
                  syncUserProfile(updatedUser).catch(console.error);
                  saveTransaction(tx).catch(console.error);
                }
                addToast("success", `[관리자 승인] ${points}P가 지급되었습니다.`);
              }}
            />
          )}

          {visibleScreen === "testlab" && (
            <TestLabScreen onNavigate={handleNavigate} />
          )}

          {visibleScreen === "points" && (
            <PointsScreen
              points={user.points}
              history={history}
              onNavigate={handleNavigate}
            />
          )}

          {visibleScreen === "benefits" && (
            <BenefitsScreen
              coupons={AVAILABLE_COUPONS}
              userPoints={user.points}
              onNavigate={handleNavigate}
              onSelectCoupon={handleSelectCoupon}
            />
          )}

          {visibleScreen === "coupon" && (
            <CouponScreen
              userPoints={user.points}
              availableCoupons={AVAILABLE_COUPONS}
              myCoupons={myCoupons}
              onExchange={handleExchangeCoupon}
              onUseCoupon={handleUseCoupon}
              onNavigate={handleNavigate}
              selectedCoupon={selectedCouponForExchange}
            />
          )}

          {visibleScreen === "sports" && (
            <SportsScreen
              onNavigate={handleNavigate}
              onStartMission={handleStartMission}
            />
          )}

          {visibleScreen === "profile" && (
            <ProfileScreen
              user={user}
              couponCount={myCoupons.length}
              onNavigate={handleNavigate}
              onUpdateName={handleUpdateName}
              onResetData={handleResetData}
              onLogout={handleLogout}
            />
          )}
        </main>

        {/* Persistent Bottom Navigation */}
        {allowed && <BottomNav
          currentScreen={visibleScreen}
          onNavigate={handleNavigate}
          couponCount={myCoupons.filter((c) => !c.used).length}
        />}
      </div>
    </div>
  );
}
