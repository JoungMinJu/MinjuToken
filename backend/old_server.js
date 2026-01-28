
const express = require('express');
const { ethers } = require('ethers');
require('dotenv').config();

const app = express(); // express 어플리케이션 생성
app.use(express.json()); 
// app.use() : 미들웨어 등록
// express.json(): JSON 파싱 미들웨어. 요청의 body를 자동으로 json으로 변환

// Giwa Sepolia 프로바이더 설정
const provider = new ethers.JsonRpcProvider(
    process.env.GIWA_RPC_URL || 'https://sepolia-rpc.giwa.io'
);
// JsonRpcProvider : 블록체인 네트워크와 통신하는 객체
// provider = 블록체인 읽기 전용 ! 쓰기는 못함!

// 월렛 설정. wallet = 읽기 + 쓰기 다 된다
// 파라미터 = (개인키, 어느 네트워크?)
const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

// 컨트랙트 ABI (SimpleToken의 필요한 함수들만)
// abi = 바이너리 수준의 인터페이스 = 컨트랙트의 "사용 설명서"
// => 형식 = function 함수이름(파라미터타임) 수식어 returns (반환타입)
// 컨트랙트 객체가 ! 보고 사용하라고 ! 만들어서 ! 넘겨준다!
const contractABI = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function totalSupply() view returns (uint256)',
  'function balanceOf(address) view returns (uint256)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function mint(address to, uint256 amount) returns (bool)',
  'event Transfer(address indexed from, address indexed to, uint256 value)',
  'event Mint(address indexed to, uint256 value)'
];

// 컨트랙트 인스턴스. 
const contract = new ethers.Contract(
    process.env.CONTRACT_ADDRESS, // 컨트랙트 주소
    contractABI, // 사용 설명서 
    wallet // 누가 호출 ? 
);

// 헬스체크
app.get('/health', (req, res) => {
    res.json({ status: 'ok', network: 'Giwa Sepolia'});
});

// 토큰 정보 조회
app.get('/token/info', async (req, res) => {
    try {
        // 여러 개의 비동기 작업을 동시에 ! 실행
        // 모두 완료되면 결과를 배열로 반환
        const [name, symbol, decimals, totalSupply] = await Promise.all([
            contract.name(),
            contract.symbol(),
            contract.decimals(),
            contract.totalSupply()
        ]);

        res.json({
            success: true,
            data: {
                name, // js : 키와 변수명 같아서 생략
                symbol,
                decimals: Number(decimals), // decimal(BigInt)를 일반 숫자로 변환
                totalSupply: ethers.formatUnits(totalSupply, decimals), // totalSupply / (10 ^ decimals)
                contractAddress: process.env.CONTRACT_ADDRESS
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// 잔액 조회
app.get('/balance/:address', async (req, res) => {
    try {
        const { address } = req.params;

        if (!ethers.isAddress(address)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid address'
            });
        }

        const balance = await contract.balanceOf(address);
        const decimals = await contract.decimals();

        res.json({
            success: true,
            data: {
                address,
                balance: ethers.formatUnits(balance, decimals),
                balanceRaw: balance.toString()
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// 토큰 발급 (민팅)
app.post('/mint', async (req, res) => {
    try {
        const { toAddress, amount } = req.body;

        if (!toAddress || !amount) {
            return res.status(400).json({
                success: false,
                error: 'toAddress and amount are required'
            });
        }

        if (!ethers.isAddress(toAddress)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid address'
            });
        }

        const decimals = await contract.decimals(); // 소수점 자리수 가져오기
        const amountInWei = ethers.parseUnits(amount.toString(), decimals);

        console.log(`Minting ${amount} tokens to ${toAddress} ...`);

        // tx : 트랜잭션 객체 (아직 블록에 포함 안됨!)
        const tx = await contract.mint(toAddress, amountInWei);
        console.log('Transaction sent: ', tx.hash);

        // 트랜잭션이 블록에 포함될 때까지 기다림
        const receipt = await tx.wait();
        console.log('Transaction confirmed: ', receipt.hash);

        res.json({
            success: true,
            data: {
                transactionHash: receipt.hash,
                toAddress,
                amount,
                blockNumber: receipt.blockNumber
            }
        });
    } catch (error) {
        console.error('Mint error: ', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// 토큰 송금
app.post('/transfer', async (req, res) => {
    try {
        const { toAddress, amount } = req.body;

        if (!toAddress || !amount) {
            return res.status(400).json({
                success: false,
                error: 'toAddress and amount are required'
            });
        }

        if (!ethers.isAddress(toAddress)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid address'
            });
        }

        const decimals = await contract.decimals();
        const amountInWei = ethers.parseUnits(amount.toString(), decimals);

        console.log(`Transfering ${amount} tokens to ${toAddress}...`);

        const tx = await contract.transfer(toAddress, amountInWei);
        console.log('Transaction sent: ', tx.hash);

        const receipt = await tx.wait();
        console.log('Transaction confirmed: ', receipt.hash);

        res.json({
            success: true,
            data: {
                transactionHash: receipt.hash,
                fromAddress: wallet.address,
                toAddress,
                blockNumber: receipt.blockNumber
            }
        });
    } catch (error) {
        console.error('Transfer error: ', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// 트랜잭션 조회
app.get('/transaction/:hash', async (req, res) => {
    try {
        const { hash } = req.params;

        const receipt = await provider.getTransactionReceipt(hash);

        if (!receipt) {
            return res.status(404).json({
                success: false,
                error: 'Transaction not found'
            });
        }

        res.json({
            success: true,
            data: {
                transactionHash: receipt.hash,
                blockNumber: receipt.blockNumber,
                from : receipt.from,
                to: receipt.to,
                status: receipt.status === 1? 'succes' : 'failed',
                gasUsed: receipt.gasUsed.toString()
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

const PORT = process.env.PORT || 3000;


app.listen(PORT, () => { // 서버 시작
  console.log(`🚀 API Server running on port ${PORT}`);
  console.log(`📡 Connected to Giwa Sepolia`);
  console.log(`📝 Contract Address: ${process.env.CONTRACT_ADDRESS}`);
  console.log(`👛 Wallet Address: ${wallet.address}`);
});


/*
    < 전체 흐름 요약 >
    
    서버 시작
    라이브러리 로드 (express, ethers, dotenv)
    .env 파일 읽기
    Express 앱 생성
    Provider 연결 (블록체인 읽기)
    Wallet 생성 (블록체인 쓰기)
    Contract 객체 생성
    라우트 등록 (GET /health, POST /transfer...)
    서버 시작
    로그 출력
    ...

*/

// 이더 잔액 보기
app.get('/eth-balance/:address', async (req, res) => {
    try {
        const { address } = req.params;

        if (!ethers.isAddress(address)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid address'
            });
        }

        const balance = await provider.getBalance(address);

        res.json({
            success: true,
            data: {
                address,
                ethBalance: ethers.formatEther(balance),
                ethBalanceRaw: balance.toString()
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});