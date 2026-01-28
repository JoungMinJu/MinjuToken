const express = require('express');
const cors = require('cors');
const { ethers } = require('ethers');
require('dotenv').config();

const app = express();

app.use(cors());
app.use(express.json());

const provider = new ethers.JsonRpcProvider(
    process.env.GIWA_RPC_URL || 'htts://sepolia-rpc.giwa.io'
);

const contractABI = [
    'function name() view returns (string)',
    'function symbol() view returns (string)',
    'function decimals() view returns (uint8)',
    'function totalSupply() view returns (uint256)',
    'function balanceOf(address) view returns (uint256)',
    'event Transfer(address indexed from, address indexed to, uint256 value)'
];

const contractAddress = process.env.CONTRACT_ADDRESS;
const contract = new ethers.Contract(contractAddress, contractABI, provider);

// 헬스 체크
app.get('/health', (req, res) => {
    res.json({ status : "OK", network : "Giwa Sepolia"})
});

// 토큰 정보
app.get('/token/info', async (req, res) => {
    try {
        const [name, symbol, decimals, totalSupply] = await Promise.all([
            contract.name(),
            contract.symbol(),
            contract.decimals(),
            contract.totalSupply()
        ]);

        res.json({
            success : true,
            data : {
                name,
                symbol,
                decimals : Number(decimals),
                totalSupply : ethers.formatUnits(totalSupply, decimals),
                contractAddress
            }
        });
    } catch (error) {
        res.status(500).json({success: false, error: error.message});
    }
});

// 잔액 조회
app.get('/balance/:address', async (req, res) => {
    try {
        const { address } = req.params;

        if (!ethers.isAddress(address)) {
            return res.status(400).json(
                { success :false,
                    error : 'Invalid address'
                }
            );
        }

        const balance = await contract.balanceOf(address);
        const decimals = await contract.decimals();

        res.json({
            success : true,
            data : {
                address,
                balance : ethers.formatUnits(balance, decimals),
                balanceRaw : balance.toString()
            }
        });
    } catch (error) {
        res.status(500).json({
            success : false,
            error : error.message
        })
    }
});

// ETH 잔액 조회
app.get('/eth-balance/:address', async (req, res) => {
    try {
        const { address } = req.params;

        if (!ethers.isAddress(address)) {
            return res.status(400).json({
                success : false,
                error : 'Invalid address'
            });
        }

        const balance = await provider.getBalance(address);

        res.json({
            success : true,
            data : {
                address, 
                ethBalance : ethers.formatEther(balance),
                ethBalanceRaw : balance.toString()
            }
        });
    } catch (error) {
        res.status(500).json({
            success : false,
            error : error.message
        })
    }
});

// 트랜잭션 조회
app.get('/transaction/:hash', async (req, res) => {
    try {
        const { hash } = req.params;
        const receipt = await provider.getTransactionReceipt(hash);

        if (!receipt) {
            return res.status(404).json({
                success : false,
                error : 'Transaction not found'
            });
        }

        res.json({
            success : true,
            data: {
                transactionHash : receipt.hash,
                blockNumber: receipt.blockNumber,
                from : receipt.from,
                to : receipt.to,
                status : receipt.status === 1 ? 'success' : 'failed',
                getUsed : receipt.getUsed.toString()
            }
        });
    } catch (error) {
        res.status(500).json({
            success : false,
            error : error.message
        });
    }
});

// Transfer 이벤트 목록
app.get('/events/transfer', async (req, res) => {
    try {
        const { address, limit = 10 } = req.query;

        let filter;
        if (address) {
            // 특정 주소 관련 Transfer 이라면
            // 'Form = address'인 트랜잭션만 가져오기 위한 필터 설정
            filter = contract.filters.Transfer(address, null);
        } else {
            filter = contract.filters.Transfer();
        }

        // 최근 1000 블록 안에서 조건에 맞는 이벤트 다 찾아달라하는거
        const events = await contract.queryFilter(filter, -1000, 'latest');
        const transfers = events.slice(-limit).map(event => ({
            from : event.args.from,
            to : event.args.to,
            value: ethers.formatUnits(event.args.value, 18),
            txHash : event.transactionHash,
            blockNumber : event.blockNumber
        }));

        res.json({
            success : true,
            data : transfers
        })
    } catch ( error ) {
        res.status(500).json({
            success : false,
            error : error.message
        })
    }
});


const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
    console.log(`🚀 API  Server running on port ${PORT}`);
    console.log(`📡 Connected to Giwa Sepolia`);
    console.log(`📝 Contract Address: ${contractAddress}\n`);
})