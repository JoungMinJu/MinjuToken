
const API_URL =  CONFIG.API_URL;
const CONTRACT_ADDRESS = CONFIG.CONTRACT_ADDRESS;
const CONTRACT_ABI = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function balanceOf(address) view returns (uint256)',
  'function transfer(address to, uint256 amount)',
  'event Transfer(address indexed from, address indexed to, uint256 value)'
];

let provider, signer, contract, userAddress;

// 페이지 로드 시
window.addEventListener('load', async () => {
  loadRecentTransfers();
  
  // MetaMask 설치 확인
  if (typeof window.ethereum === 'undefined') {
    document.getElementById('connectBtn').textContent = 'MetaMask 설치 필요';
    document.getElementById('connectBtn').onclick = () => {
      window.open('https://metamask.io/download/', '_blank');
    };
    return;
  }
  
  // 이미 연결되어 있으면 자동 로드
  const accounts = await window.ethereum.request({ method: 'eth_accounts' });
  if (accounts.length > 0) {
    connectWallet();
  }
});

// 지갑 연결
document.getElementById('connectBtn').onclick = connectWallet;

async function connectWallet() {
  try {
    // ethers v5 방식
    provider = new ethers.providers.Web3Provider(window.ethereum);
    await provider.send("eth_requestAccounts", []);
    signer = provider.getSigner();
    userAddress = await signer.getAddress();
    contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
    
    // Giwa Sepolia 네트워크 확인
    const network = await provider.getNetwork();
    if (network.chainId !== CONFIG.NETWORK.chainId) {
      await switchToGiwaSepolia();
    }
    
    await updateWalletInfo();
    
    document.getElementById('connectBtn').textContent = '연결됨';
    document.getElementById('connectBtn').disabled = true;
    document.getElementById('walletInfo').classList.remove('hidden');
    document.getElementById('transferSection').classList.remove('hidden');
    
    // 이벤트 리스닝
    contract.on("Transfer", (from, to, value) => {
      if (from === userAddress || to === userAddress) {
        console.log('Transfer 이벤트 감지!');
        updateWalletInfo();
        loadRecentTransfers();
      }
    });
    
  } catch (error) {
    console.error(error);
    alert('지갑 연결 실패: ' + error.message);
  }
}

// Giwa Sepolia 네트워크 추가/전환
async function switchToGiwaSepolia() {
  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: CONFIG.NETWORK.chainIdHex }],
    });
  } catch (switchError) {
    if (switchError.code === 4902) {
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [{
          chainId: CONFIG.NETWORK.chainIdHex,
          chainName: CONFIG.NETWORK.name,
          rpcUrls: [CONFIG.NETWORK.rpcUrl],
          nativeCurrency: CONFIG.NETWORK.nativeCurrency,
          blockExplorerUrls: [CONFIG.NETWORK.blockExplorerUrl]
        }]
      });
    } else {
      throw switchError;
    }
  }
}

// 지갑 정보 업데이트
async function updateWalletInfo() {
  try {
    const ethRes = await fetch(`${API_URL}/eth-balance/${userAddress}`);
    const ethData = await ethRes.json();
    
    const mtoRes = await fetch(`${API_URL}/balance/${userAddress}`);
    const mtoData = await mtoRes.json();
    
    document.getElementById('walletAddress').textContent = 
      userAddress.slice(0, 6) + '...' + userAddress.slice(-4);
    document.getElementById('ethBalance').textContent = 
      parseFloat(ethData.data.ethBalance).toFixed(4) + ' ETH';
    document.getElementById('mtoBalance').textContent = 
      parseFloat(mtoData.data.balance).toFixed(2) + ' MTO';
      
  } catch (error) {
    console.error('잔액 조회 실패:', error);
  }
}

// MetaMask에 토큰 추가
document.getElementById('addTokenBtn').onclick = async () => {
  try {
    await window.ethereum.request({
      method: 'wallet_watchAsset',
      params: {
        type: 'ERC20',
        options: {
          address: CONTRACT_ADDRESS,
          symbol: CONFIG.TOKEN.symbol,
          decimals: CONFIG.TOKEN.decimals
        }
      }
    });
    alert('토큰이 MetaMask에 추가되었습니다!');
  } catch (error) {
    console.error('토큰 추가 실패:', error);
  }
};

// 토큰 전송
document.getElementById('transferBtn').onclick = async () => {
  const to = document.getElementById('toAddress').value;
  const amount = document.getElementById('amount').value;
  const statusDiv = document.getElementById('transferStatus');
  
  if (!ethers.utils.isAddress(to)) {
    statusDiv.innerHTML = '<p class="error">❌ 올바른 주소를 입력하세요</p>';
    return;
  }
  
  if (!amount || amount <= 0) {
    statusDiv.innerHTML = '<p class="error">❌ 올바른 수량을 입력하세요</p>';
    return;
  }
  
  try {
    statusDiv.innerHTML = '<p class="pending">⏳ MetaMask에서 승인해주세요...</p>';
    
    // ethers v5 방식
    const tx = await contract.transfer(
      to,
      ethers.utils.parseUnits(amount, "18")
    );
    
    statusDiv.innerHTML = `<p class="pending">⏳ 트랜잭션 처리 중...<br>
      <a href="https://sepolia-explorer.giwa.io/tx/${tx.hash}" target="_blank">
        탐색기에서 보기
      </a></p>`;
    
    await tx.wait();
    
    statusDiv.innerHTML = `<p class="success">✅ 전송 완료!<br>
      <a href="https://sepolia-explorer.giwa.io/tx/${tx.hash}" target="_blank">
        ${tx.hash.slice(0, 10)}...
      </a></p>`;
    
    document.getElementById('toAddress').value = '';
    document.getElementById('amount').value = '';
    
    setTimeout(() => {
      statusDiv.innerHTML = '';
    }, 5000);
    
  } catch (error) {
    console.error(error);
    let errorMsg = error.message;
    
    if (error.code === 4001) {
      errorMsg = '사용자가 거래를 거부했습니다';
    } else if (error.code === 'INSUFFICIENT_FUNDS') {
      errorMsg = '❌ ETH 잔액 부족! Faucet에서 받으세요: https://faucet.lambda256.io/giwa-sepolia';
    } else if (error.message.includes('gas')) {
      errorMsg = '❌ 가스 추정 실패! ETH 잔액을 확인하세요';
    } else if (error.message.includes('insufficient funds')) {
      errorMsg = '❌ 잔액 부족 (ETH 또는 MTO)';
    }
    
    statusDiv.innerHTML = `<p class="error">${errorMsg}</p>`;
  }
};

// 최근 거래 불러오기
async function loadRecentTransfers() {
  try {
    const res = await fetch(`${API_URL}/events/transfers?limit=10`);
    const data = await res.json();
    
    const historyDiv = document.getElementById('transferHistory');
    
    if (!data.success || data.data.length === 0) {
      historyDiv.innerHTML = '<p style="color: #999;">거래 내역이 없습니다.</p>';
      return;
    }
    
    historyDiv.innerHTML = data.data.reverse().map(tx => `
      <div class="transfer-item">
        <div>
          <strong>${tx.from.slice(0, 6)}...${tx.from.slice(-4)}</strong>
          →
          <strong>${tx.to.slice(0, 6)}...${tx.to.slice(-4)}</strong>
        </div>
        <div>${parseFloat(tx.value).toFixed(2)} ${CONFIG.TOKEN.symbol}</div>
        <div>
          <a href="https://sepolia-explorer.giwa.io/tx/${tx.txHash}" target="_blank">
            Tx
          </a>
        </div>
      </div>
    `).join('');
    
  } catch (error) {
    console.error('거래 내역 로드 실패:', error);
    document.getElementById('transferHistory').innerHTML = 
      '<p style="color: #999;">거래 내역을 불러올 수 없습니다.</p>';
  }
}