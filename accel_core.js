/* 加速模型與壽命外推模組的共用計算核心（純函式，無外部相依）。
   公式出處：
   - Arrhenius：NIST/SEMATECH e-Handbook 8.1.5.1，k = 8.617e-5 eV/K
   - 電壓：NIST 8.1.5.3 的 inverse power（t ∝ V^−β）與 exponential（t ∝ e^−BV）兩種形式
   - Peck：Peck, IRPS 1986（t ∝ RH^−n · exp(Ea/kT)）
   - Coffin-Manson：NIST 8.1.5.3（N_f ∝ ΔT^−β）
   - 失效率上限：λ = χ²(CL, 2r+2) / (2 · 等效元件時數)，FIT = λ × 1e9（ADI、Renesas 可靠度計算說明）
   卡方反函數用不完全 gamma 函數數值求解，不用近似式，0～數十個失效都準到小數點後 4 位以上。 */
(function(g){
  var K = 8.617e-5;               // eV/K
  function TK(c){ return c + 273.15; }
  function afArrhenius(Ea, Tuse_c, Tstress_c){
    return Math.exp((Ea / K) * (1/TK(Tuse_c) - 1/TK(Tstress_c)));
  }
  function afVoltExp(gamma, Vuse, Vstress){ return Math.exp(gamma * (Vstress - Vuse)); }
  function afVoltPow(n, Vuse, Vstress){ return Math.pow(Vstress / Vuse, n); }
  function afPeck(n, Ea, RHuse, RHstress, Tuse_c, Tstress_c){
    return Math.pow(RHstress / RHuse, n) * afArrhenius(Ea, Tuse_c, Tstress_c);
  }
  function afCoffinManson(beta, dTuse, dTstress){ return Math.pow(dTstress / dTuse, beta); }

  // ln Γ(x)：Lanczos 近似
  function lnGamma(x){
    var c=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.1208650973866179e-2,-0.5395239384953e-5];
    var y=x, t=x+5.5; t-=(x+0.5)*Math.log(t);
    var s=1.000000000190015; for(var j=0;j<6;j++){ y+=1; s+=c[j]/y; }
    return -t+Math.log(2.5066282746310005*s/x);
  }
  // 正規化下不完全 gamma P(a,x)
  function gammaP(a, x){
    if(x<=0) return 0;
    var gln=lnGamma(a);
    if(x<a+1){
      var ap=a, sum=1/a, del=sum;
      for(var n=0;n<500;n++){ ap+=1; del*=x/ap; sum+=del; if(Math.abs(del)<Math.abs(sum)*1e-15) break; }
      return sum*Math.exp(-x+a*Math.log(x)-gln);
    }
    var b=x+1-a, c=1/1e-300, d=1/b, h=d;
    for(var i=1;i<500;i++){
      var an=-i*(i-a); b+=2; d=an*d+b; if(Math.abs(d)<1e-300) d=1e-300;
      c=b+an/c; if(Math.abs(c)<1e-300) c=1e-300; d=1/d; var del2=d*c; h*=del2;
      if(Math.abs(del2-1)<1e-15) break;
    }
    return 1-Math.exp(-x+a*Math.log(x)-gln)*h;
  }
  // 卡方分布的反累積函數：回傳 x 使 P(χ² ≤ x; dof) = p
  function chi2inv(p, dof){
    var lo=0, hi=Math.max(10, dof*10);
    while(gammaP(dof/2, hi/2) < p) hi*=2;
    for(var i=0;i<200;i++){
      var mid=(lo+hi)/2;
      if(gammaP(dof/2, mid/2) < p) lo=mid; else hi=mid;
    }
    return (lo+hi)/2;
  }
  // 失效率上限（FIT）。devHours = 元件數 × 時數 × AF
  function fitUpper(failures, devHours, cl){
    return chi2inv(cl, 2*failures+2) / (2*devHours) * 1e9;
  }
  // 0 失效時，要證明 targetFIT 所需的等效元件時數
  function devHoursNeeded(targetFIT, failures, cl){
    return chi2inv(cl, 2*failures+2) / (2*targetFIT*1e-9);
  }
  g.ACCEL = { K:K, afArrhenius:afArrhenius, afVoltExp:afVoltExp, afVoltPow:afVoltPow,
    afPeck:afPeck, afCoffinManson:afCoffinManson, chi2inv:chi2inv, gammaP:gammaP,
    fitUpper:fitUpper, devHoursNeeded:devHoursNeeded };
})(typeof window!=='undefined'?window:globalThis);
